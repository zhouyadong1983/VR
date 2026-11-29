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

    private static void StreamTracker(IntPtr table, ActionProbe actions)
    {
        var getPoses = Slot<GetPoses>(table, 11);
        var getRole = Slot<GetDeviceRole>(table, 18);
        var deviceClass = Slot<GetDeviceClass>(table, 19);
        var readText = Slot<GetStringProperty>(table, 27);
        var poll = Slot<PollEvent>(table, 29);
        var poses = new Pose[DeviceCount];
        var boundDevices = new SortedSet<uint>();
        ulong previousOrigin = 0;
        uint originDevice = uint.MaxValue;
        uint previousDevice = uint.MaxValue;
        string calibrationKey = null;
        bool knownPPGunMount = false;
        int sequence = 0;
        int presses = 0;
        bool armed = false;
        bool lastHeld = false;
        Pose pressHead = new Pose();
        Pose pressTracker = new Pose();

        while (!stopBridge)
        {
            getPoses(TrackingUniverseStanding, 0, poses, DeviceCount);
            DigitalAction action;
            int actionError = actions.Read(out action);
            if (sequence % 40 == 0)
            {
                boundDevices.Clear();
                actions.ReadBoundDevices(boundDevices);
            }

            if (action.Origin != previousOrigin)
            {
                previousOrigin = action.Origin;
                originDevice = actions.ResolveDevice(previousOrigin);
            }
            uint actionDevice = originDevice;
            if (actionDevice == uint.MaxValue && boundDevices.Count == 1) actionDevice = boundDevices.Min;
            uint tracker = SelectTracker(poses, deviceClass, actionDevice);
            bool deviceChanged = tracker != previousDevice;
            string nextKey = deviceChanged || sequence % 40 == 0
                ? ReadCalibrationKey(readText, getRole, tracker, out knownPPGunMount) : calibrationKey;
            if (deviceChanged || nextKey != calibrationKey)
            {
                previousDevice = tracker;
                calibrationKey = nextKey;
                armed = false;
                lastHeld = false;
                pressHead = new Pose();
                pressTracker = new Pose();
            }

            bool tracked = tracker < DeviceCount && poses[tracker].Valid != 0;
            bool actionActive = actionError == 0 && action.Active != 0 && tracked && actionDevice == tracker;
            bool held = actionActive && action.State != 0;
            if (!actionActive) armed = false;
            else if (!held) armed = true;
            else if (armed && !lastHeld)
            {
                presses++;
                pressHead = poses[0];
                pressTracker = poses[tracker];
            }
            lastHeld = held;

            var message = new StringBuilder(460);
            string status = !tracked ? "no_tracker" : poses[0].Valid == 0 ? "no_head" : "ready";
            message.Append("{\"status\":\"").Append(status).Append("\",\"sequence\":").Append(++sequence)
                .Append(",\"device\":").Append(tracker < DeviceCount ? (int)tracker : -1);
            if (calibrationKey != null) message.Append(",\"calibrationKey\":\"").Append(calibrationKey).Append('"');
            message.Append(",\"knownPPGunMount\":").Append(knownPPGunMount ? "true" : "false")
                .Append(",\"actionActive\":").Append(actionActive ? "true" : "false")
                .Append(",\"actionError\":").Append(actionError)
                .Append(",\"held\":").Append(armed && held ? "true" : "false")
                .Append(",\"presses\":").Append(presses).Append(",\"head\":");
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
                bool? state = tracked && actionError == 0 ? actions.ReadSideButton(name, tracker) : null;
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
