using System;
using System.Collections.Generic;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;

public static partial class TrackerProbe
{
    private const int SerialNumberProperty = 1002;
    private const int InputProfileProperty = 1037;
    private const int ControllerTypeProperty = 7000;

    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    private delegate int GetDeviceRole(uint index);

    private static Thread bridge;
    private static volatile bool stopBridge;
    private static volatile string bridgeSnapshot = "{\"status\":\"starting\"}";

    public static void StartBridge(string runtimeDll, string manifestPath)
    {
        if (bridge != null && bridge.IsAlive) throw new InvalidOperationException("PPGun bridge is already running.");
        stopBridge = false;
        bridgeSnapshot = "{\"status\":\"starting\"}";
        bridge = new Thread(() =>
        {
            try
            {
                WithOpenVr(runtimeDll, getInterface =>
                {
                    StreamTracker(
                        GetRequiredInterface(getInterface, SystemInterface),
                        new ActionProbe(GetRequiredInterface(getInterface, ActionInterface), manifestPath));
                    return true;
                });
            }
            catch (Exception error)
            {
                bridgeSnapshot = "{\"status\":\"runtime_error\"}";
                Console.Error.WriteLine("PPGun input bridge: " + error.Message);
            }
        }) { IsBackground = true, Name = "PPGun SteamVR input" };
        bridge.Start();
    }

    public static string ReadBridge() { return bridgeSnapshot; }

    public static void StopBridge()
    {
        stopBridge = true;
        if (bridge != null) bridge.Join(1000);
    }

    private sealed class BridgeTrigger
    {
        public int Presses { get; private set; }
        public int DigitalDowns { get; private set; }
        public float AnalogPeak { get; private set; }
        public bool Held { get; private set; }
        private bool digitalArmed;
        private bool analogArmed;
        private bool analogHeld;

        public void ResetDevice()
        {
            digitalArmed = false;
            analogArmed = false;
            Held = false;
            analogHeld = false;
            DigitalDowns = 0;
            AnalogPeak = 0;
        }

        public bool Sample(bool digitalActive, DigitalAction digital, float? travel)
        {
            bool digitalHeld = digitalActive && digital.State != 0;
            if (digitalHeld && digital.Changed != 0) DigitalDowns++;
            if (travel.HasValue) AnalogPeak = Math.Max(AnalogPeak, travel.Value);
            analogHeld = travel.HasValue && travel.Value >= (analogHeld ? 0.42f : 0.65f);
            bool held = digitalHeld || analogHeld;
            bool down = !Held && ((digitalArmed && digitalHeld) || (analogArmed && analogHeld));
            // An input path that drops out must report a release before it can fire again.
            digitalArmed = digitalActive && (!digitalHeld || digitalArmed);
            analogArmed = travel.HasValue && (!analogHeld || analogArmed);
            Held = held;
            if (down) Presses++;
            return down;
        }
    }

    private static uint ActionDevice(ActionProbe actions, ulong origin, SortedSet<uint> boundDevices)
    {
        uint device = actions.ResolveDevice(origin);
        return device == uint.MaxValue && boundDevices.Count == 1 ? boundDevices.Min : device;
    }

    private static void StreamTracker(IntPtr table, ActionProbe actions)
    {
        var getPoses = Slot<GetPoses>(table, 11);
        var getRole = Slot<GetDeviceRole>(table, 18);
        var deviceClass = Slot<GetDeviceClass>(table, 19);
        var readText = Slot<GetStringProperty>(table, 27);
        var poll = Slot<PollEvent>(table, 29);
        var poses = new Pose[DeviceCount];
        var boundDevices = new SortedSet<uint>();
        var analogBoundDevices = new SortedSet<uint>();
        var trigger = new BridgeTrigger();
        uint previousDevice = uint.MaxValue;
        string calibrationKey = null;
        bool knownPPGunMount = false;
        int sequence = 0;
        Pose pressHead = new Pose();
        Pose pressTracker = new Pose();

        while (!stopBridge)
        {
            getPoses(TrackingUniverseStanding, 0, poses, DeviceCount);
            var action = new DigitalAction();
            var analog = new AnalogAction();
            int updateError = actions.Update();
            int actionError = updateError == 0 ? actions.ReadTrigger(out action) : updateError;
            bool analogAvailable = updateError == 0 && actions.ReadTravel(out analog);
            if (sequence % 40 == 0)
            {
                boundDevices.Clear();
                analogBoundDevices.Clear();
                actions.ReadBoundDevices(boundDevices);
                actions.ReadBoundDevices(analogBoundDevices, true);
            }

            uint digitalDevice = ActionDevice(actions, action.Origin, boundDevices);
            uint analogDevice = ActionDevice(actions, analog.Origin, analogBoundDevices);
            uint tracker = SelectTracker(poses, deviceClass, digitalDevice == uint.MaxValue ? analogDevice : digitalDevice);
            bool deviceChanged = tracker != previousDevice;
            string nextKey = deviceChanged || sequence % 40 == 0
                ? ReadCalibrationKey(readText, getRole, tracker, out knownPPGunMount) : calibrationKey;
            if (deviceChanged || nextKey != calibrationKey)
            {
                previousDevice = tracker;
                calibrationKey = nextKey;
                trigger.ResetDevice();
                pressHead = new Pose();
                pressTracker = new Pose();
            }

            bool tracked = tracker < DeviceCount && poses[tracker].Valid != 0;
            bool digitalActive = actionError == 0 && action.Active != 0 && tracked && digitalDevice == tracker;
            float? travel = analogAvailable && tracked && analogDevice == tracker
                ? (float?)Math.Max(0f, Math.Min(1f, analog.Travel)) : null;
            bool actionActive = digitalActive || travel.HasValue;
            if (trigger.Sample(digitalActive, action, travel))
            {
                pressHead = poses[0];
                pressTracker = poses[tracker];
            }

            var message = new StringBuilder(460);
            string status = !tracked ? "no_tracker" : poses[0].Valid == 0 ? "no_head" : "ready";
            message.Append("{\"status\":\"").Append(status).Append("\",\"sequence\":").Append(++sequence)
                .Append(",\"device\":").Append(tracker < DeviceCount ? (int)tracker : -1);
            if (calibrationKey != null) message.Append(",\"calibrationKey\":\"").Append(calibrationKey).Append('"');
            message.Append(",\"knownPPGunMount\":").Append(knownPPGunMount ? "true" : "false")
                .Append(",\"actionActive\":").Append(actionActive ? "true" : "false")
                .Append(",\"actionError\":").Append(actionError)
                .Append(",\"held\":").Append(trigger.Held ? "true" : "false")
                .Append(",\"presses\":").Append(trigger.Presses)
                .Append(",\"triggerDigitalDowns\":").Append(trigger.DigitalDowns)
                .Append(",\"triggerAnalogPeak\":").Append(travel.HasValue
                    ? trigger.AnalogPeak.ToString("0.000", CultureInfo.InvariantCulture) : "null")
                .Append(",\"head\":");
            AppendMatrix(message, poses[0]);
            message.Append(",\"tracker\":");
            AppendMatrix(message, tracked ? poses[tracker] : new Pose());
            message.Append(",\"pressHead\":");
            AppendMatrix(message, pressHead);
            message.Append(",\"pressTracker\":");
            AppendMatrix(message, pressTracker);
            message.Append(",\"sideButtons\":{");
            for (int index = 0; index < SideButtons.Length; index++)
            {
                string name = SideButtons[index];
                bool? state = tracked && updateError == 0 ? actions.ReadSideButton(name, tracker) : null;
                if (index > 0) message.Append(',');
                message.Append('"').Append(name).Append("\":")
                    .Append(state.HasValue ? (state.Value ? "true" : "false") : "null");
            }
            message.Append('}');
            message.Append('}');
            bridgeSnapshot = message.ToString();

            var item = new VrEvent();
            for (int count = 0; count < 64 && poll(ref item, 64); count++)
            {
                // Keep the native event queue drained; input edges come from the bound action.
            }
            Thread.Sleep(12);
        }
    }

    private static string ReadCalibrationKey(GetStringProperty readText, GetDeviceRole getRole, uint tracker,
        out bool knownPPGunMount)
    {
        knownPPGunMount = false;
        if (tracker >= DeviceCount) return null;
        string serial = ReadProperty(readText, tracker, SerialNumberProperty);
        string controllerType = ReadProperty(readText, tracker, ControllerTypeProperty);
        knownPPGunMount = controllerType == "vive_tracker_handed" &&
            ReadProperty(readText, tracker, 1001) == "VIVE Tracker Pro MV";
        if (serial == "unknown" || controllerType == "unknown") return null;
        string inputProfile = ReadProperty(readText, tracker, InputProfileProperty);
        string role = getRole(tracker).ToString(CultureInfo.InvariantCulture);
        string identity = string.Join("\0", serial, controllerType, inputProfile, role);
        using (var hash = SHA256.Create())
        {
            return BitConverter.ToString(hash.ComputeHash(Encoding.UTF8.GetBytes(identity))).Replace("-", "");
        }
    }

    private static uint SelectTracker(Pose[] poses, GetDeviceClass deviceClass, uint bound)
    {
        if (bound > 0 && bound < DeviceCount && poses[bound].Connected != 0)
        {
            int kind = deviceClass(bound);
            if (kind == GenericTracker || kind == Controller) return bound;
        }
        uint candidate = uint.MaxValue;
        for (uint index = 1; index < DeviceCount; index++)
        {
            if (poses[index].Connected == 0 || deviceClass(index) != GenericTracker) continue;
            if (candidate != uint.MaxValue) return uint.MaxValue;
            candidate = index;
        }
        return candidate;
    }

    private static void AppendMatrix(StringBuilder output, Pose pose)
    {
        if (pose.Valid == 0)
        {
            output.Append("null");
            return;
        }

        float[] matrix = {
            pose.RightX, pose.UpX, pose.BackX, pose.X,
            pose.RightY, pose.UpY, pose.BackY, pose.Y,
            pose.RightZ, pose.UpZ, pose.BackZ, pose.Z,
        };
        for (int index = 0; index < matrix.Length; index++)
        {
            if (!float.IsNaN(matrix[index]) && !float.IsInfinity(matrix[index])) continue;
            output.Append("null");
            return;
        }
        output.Append('[');
        for (int index = 0; index < matrix.Length; index++)
        {
            if (index > 0) output.Append(',');
            output.Append(matrix[index].ToString("G9", CultureInfo.InvariantCulture));
        }
        output.Append(']');
    }
}
