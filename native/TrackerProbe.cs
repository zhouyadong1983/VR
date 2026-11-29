using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static partial class TrackerProbe
{
    // OpenVR SDK v2.5.1, Windows x64. See openvr_capi.h for IVRSystem_022.
    private const string SystemInterface = "FnTable:IVRSystem_022";
    private const int DeviceCount = 64;
    private const int Controller = 2;
    private const int GenericTracker = 3;
    private const int TrackingUniverseStanding = 1;
    private const int BackgroundApplication = 3;
    private const int TriggerButton = 33;

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true, SetLastError = true)]
    private static extern IntPtr LoadLibraryExW(string path, IntPtr reserved, uint flags);
    [DllImport("kernel32.dll", CharSet = CharSet.Ansi, ExactSpelling = true)]
    private static extern IntPtr GetProcAddress(IntPtr library, string name);
    [DllImport("kernel32.dll", ExactSpelling = true)]
    private static extern bool FreeLibrary(IntPtr library);

    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate IntPtr InitRuntime(ref int error, int applicationType);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate void ShutdownRuntime();
    [UnmanagedFunctionPointer(CallingConvention.Cdecl, CharSet = CharSet.Ansi)]
    private delegate IntPtr GetInterface(string version, ref int error);

    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    private delegate void GetPoses(int origin, float prediction,
        [Out, MarshalAs(UnmanagedType.LPArray, SizeParamIndex = 3)] Pose[] poses, uint count);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    private delegate int GetDeviceClass(uint index);
    [UnmanagedFunctionPointer(CallingConvention.StdCall, CharSet = CharSet.Ansi)]
    private delegate uint GetStringProperty(uint index, int property, StringBuilder value, uint size, ref int error);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    private delegate int GetIntegerProperty(uint index, int property, ref int error);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    [return: MarshalAs(UnmanagedType.I1)]
    private delegate bool PollEvent(ref VrEvent value, uint size);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    [return: MarshalAs(UnmanagedType.I1)]
    private delegate bool ReadController(uint index, ref ControllerState value, uint size);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    [return: MarshalAs(UnmanagedType.I1)]
    private delegate bool InputAvailable();

    [StructLayout(LayoutKind.Explicit, Size = 80)]
    private struct Pose
    {
        [FieldOffset(0)] public float RightX;
        [FieldOffset(4)] public float UpX;
        [FieldOffset(8)] public float BackX;
        [FieldOffset(12)] public float X;
        [FieldOffset(16)] public float RightY;
        [FieldOffset(20)] public float UpY;
        [FieldOffset(24)] public float BackY;
        [FieldOffset(28)] public float Y;
        [FieldOffset(32)] public float RightZ;
        [FieldOffset(36)] public float UpZ;
        [FieldOffset(40)] public float BackZ;
        [FieldOffset(44)] public float Z;
        [FieldOffset(76)] public byte Valid;
        [FieldOffset(77)] public byte Connected;
    }

    [StructLayout(LayoutKind.Explicit, Size = 64)]
    private struct ControllerState
    {
        [FieldOffset(8)] public ulong Buttons;
        [FieldOffset(24)] public float Axis0;
        [FieldOffset(32)] public float Axis1;
        [FieldOffset(40)] public float Axis2;
        [FieldOffset(48)] public float Axis3;
        [FieldOffset(56)] public float Axis4;

        public float GetAxis(int index)
        {
            switch (index)
            {
                case 0: return Axis0;
                case 1: return Axis1;
                case 2: return Axis2;
                case 3: return Axis3;
                case 4: return Axis4;
                default: return 0;
            }
        }
    }

    [StructLayout(LayoutKind.Explicit, Size = 64)]
    private struct VrEvent
    {
        [FieldOffset(0)] public uint Type;
        [FieldOffset(4)] public uint Index;
        [FieldOffset(16)] public uint Button;
    }

    private sealed class Device
    {
        public string Name;
        public int TriggerAxis;
        public int Poses;
        public int ControllerSamples;
        public int Down;
        public int Up;
        public int InputChanges;
        public int TriggerEvents;
        public int ReleaseEvents;
        public ulong PreviousButtons;
        public readonly SortedSet<uint> OtherButtonEvents = new SortedSet<uint>();
        public Pose FirstPose;
        public double Translation;
        public double Rotation;
        public float AnalogMin = float.PositiveInfinity;
        public float AnalogMax = float.NegativeInfinity;

        public void AddPose(Pose pose)
        {
            if (Poses == 0) FirstPose = pose;
            Poses++;
            Translation = Math.Max(Translation, Distance(pose.X - FirstPose.X, pose.Y - FirstPose.Y, pose.Z - FirstPose.Z));
            double forward = Distance(pose.BackX - FirstPose.BackX, pose.BackY - FirstPose.BackY, pose.BackZ - FirstPose.BackZ);
            double right = Distance(pose.RightX - FirstPose.RightX, pose.RightY - FirstPose.RightY, pose.RightZ - FirstPose.RightZ);
            Rotation = Math.Max(Rotation, Math.Max(forward, right));
        }

        public void AddButtons(ControllerState state)
        {
            if (ControllerSamples++ > 0 && state.Buttons != PreviousButtons)
            {
                InputChanges++;
                const ulong mask = 1UL << TriggerButton;
                if ((PreviousButtons & mask) == 0 && (state.Buttons & mask) != 0) Down++;
                if ((PreviousButtons & mask) != 0 && (state.Buttons & mask) == 0) Up++;
            }
            PreviousButtons = state.Buttons;
            if (TriggerAxis >= 0)
            {
                float value = state.GetAxis(TriggerAxis);
                AnalogMin = Math.Min(AnalogMin, value);
                AnalogMax = Math.Max(AnalogMax, value);
            }
        }

        public void AddEvent(VrEvent value)
        {
            if (value.Button == TriggerButton)
            {
                if (value.Type == 200) TriggerEvents++;
                else ReleaseEvents++;
            }
            else
            {
                OtherButtonEvents.Add(value.Button);
            }
        }

        public string Summary(uint index, bool legacy)
        {
            string poseLine = String.Format(CultureInfo.InvariantCulture,
                "#{0} {1} | pose-valid={2}, travel-m={3:F3}, rotation-change={4:F3}",
                index, Name, Poses, Translation, Rotation);
            if (!legacy) return poseLine;
            string analog = TriggerAxis < 0 || ControllerSamples == 0 ? "unavailable" :
                String.Format(CultureInfo.InvariantCulture, "{0:F3}..{1:F3}", AnalogMin, AnalogMax);
            return poseLine + "\n" + String.Format(CultureInfo.InvariantCulture,
                "  legacy-state-samples={0}, trigger-down={1}, trigger-up={2}, trigger-axis-range={3}, button-changes={4}\n" +
                "  SteamVR trigger events down/up={5}/{6}, other button event IDs={7}",
                ControllerSamples, Down, Up, analog, InputChanges,
                TriggerEvents, ReleaseEvents, OtherButtonEvents.Count == 0 ? "none" : String.Join(",", OtherButtonEvents));
        }
    }

    private static double Distance(float x, float y, float z)
    {
        return Math.Sqrt(x * x + y * y + z * z);
    }

    private static T Bind<T>(IntPtr pointer) where T : class
    {
        if (pointer == IntPtr.Zero) throw new InvalidOperationException("OpenVR entry point is unavailable.");
        return (T)(object)Marshal.GetDelegateForFunctionPointer(pointer, typeof(T));
    }

    private static T Slot<T>(IntPtr table, int index) where T : class
    {
        return Bind<T>(Marshal.ReadIntPtr(table, index * IntPtr.Size));
    }

    private static string ReadProperty(GetStringProperty read, uint index, int property)
    {
        var text = new StringBuilder(512);
        int error = 0;
        read(index, property, text, (uint)text.Capacity, ref error);
        return error == 0 && text.Length > 0 ? text.ToString() : "unknown";
    }

    private static Device DiscoverDevice(uint index, int kind, GetStringProperty readText, GetIntegerProperty readInt)
    {
        string label = kind == GenericTracker ? "Tracker" : "Controller";
        var device = new Device {
            Name = label + " / " + ReadProperty(readText, index, 1001) + " / " + ReadProperty(readText, index, 7000),
            TriggerAxis = -1
        };
        for (int axis = 0; axis < 5; axis++)
        {
            int error = 0;
            if (readInt(index, 3002 + axis, ref error) == 3 && error == 0)
            {
                device.TriggerAxis = axis;
                break;
            }
        }
        return device;
    }

    public static string Run(string runtimeDll, int seconds, string manifestPath = null)
    {
        return WithOpenVr(runtimeDll, getInterface =>
        {
            IntPtr table = GetRequiredInterface(getInterface, SystemInterface);
            ActionProbe actions = null;
            string actionStatus = "Legacy controller state and button events";
            bool legacy = String.IsNullOrEmpty(manifestPath);
            if (!legacy)
            {
                try
                {
                    actions = new ActionProbe(GetRequiredInterface(getInterface, ActionInterface), manifestPath);
                    actionStatus = "SteamVR Input trigger action manifest loaded";
                }
                catch (InvalidOperationException failure)
                {
                    actionStatus = "SteamVR Input unavailable: " + failure.Message;
                }
            }
            return Collect(table, seconds, legacy, actions, actionStatus);
        });
    }

    private static IntPtr GetRequiredInterface(GetInterface getInterface, string name)
    {
        int error = 0;
        IntPtr table = getInterface(name, ref error);
        if (table == IntPtr.Zero || error != 0)
            throw new InvalidOperationException(name + " returned error " + error + ".");
        return table;
    }

    private static T WithOpenVr<T>(string runtimeDll, Func<GetInterface, T> run)
    {
        if (IntPtr.Size != 8) throw new InvalidOperationException("Open this diagnostic in 64-bit Windows PowerShell.");
        // Search DLL dependencies beside the pinned SDK DLL or in Windows' default trusted directories.
        IntPtr library = LoadLibraryExW(Path.GetFullPath(runtimeDll), IntPtr.Zero, 0x100 | 0x1000);
        if (library == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error(), "Unable to load Valve OpenVR x64");
        try
        {
            var init = Bind<InitRuntime>(GetProcAddress(library, "VR_InitInternal"));
            var shutdown = Bind<ShutdownRuntime>(GetProcAddress(library, "VR_ShutdownInternal"));
            var getInterface = Bind<GetInterface>(GetProcAddress(library, "VR_GetGenericInterface"));
            int error = 0;
            init(ref error, BackgroundApplication);
            if (error != 0) throw new InvalidOperationException("OpenVR initialization returned " + error + ". Start SteamVR and wait for it to show Ready.");
            try { return run(getInterface); }
            finally { shutdown(); }
        }
        finally { FreeLibrary(library); }
    }

    private static string Collect(IntPtr table, int seconds, bool legacy, ActionProbe actions, string actionStatus)
    {
        var getPoses = Slot<GetPoses>(table, 11);
        var deviceClass = Slot<GetDeviceClass>(table, 19);
        var readInt = Slot<GetIntegerProperty>(table, 23);
        var readText = Slot<GetStringProperty>(table, 27);
        var poll = Slot<PollEvent>(table, 29);
        var controller = Slot<ReadController>(table, 33);
        var inputAvailable = Slot<InputAvailable>(table, 38);
        var poses = new Pose[DeviceCount];
        var devices = new SortedDictionary<uint, Device>();
        var report = new StringBuilder();
        Action<string> log = text => { Console.WriteLine(text); report.AppendLine(text); };
        log("PPGun / VIVE Tracker native diagnostic (OpenVR IVRSystem_022)");
        log(actionStatus);
        log("For the next " + seconds + " seconds: turn and move the tracker, then squeeze and release the PPGun trigger 3 times.");
        var clock = Stopwatch.StartNew();
        int totalSamples = 0;
        int inputSamples = 0;
        bool headsetConnected = false;
        int nextProgress = 5;

        while (clock.Elapsed.TotalSeconds < seconds)
        {
            getPoses(TrackingUniverseStanding, 0, poses, DeviceCount);
            totalSamples++;
            headsetConnected |= poses[0].Connected != 0;
            if (inputAvailable()) inputSamples++;
            if (actions != null) actions.Sample();

            for (uint index = 1; index < DeviceCount; index++)
            {
                Pose pose = poses[index];
                if (pose.Connected == 0) continue;
                Device device;
                if (!devices.TryGetValue(index, out device))
                {
                    int kind = deviceClass(index);
                    if (kind != GenericTracker && kind != Controller) continue;
                    device = DiscoverDevice(index, kind, readText, readInt);
                    devices.Add(index, device);
                    log("Connected #" + index + " " + device.Name);
                }

                if (pose.Valid != 0) device.AddPose(pose);
                if (legacy)
                {
                    var state = new ControllerState();
                    if (controller(index, ref state, 64)) device.AddButtons(state);
                }
            }
            var vrEvent = new VrEvent();
            for (int count = 0; count < 128 && poll(ref vrEvent, 64); count++)
            {
                Device device;
                if (legacy && (vrEvent.Type == 200 || vrEvent.Type == 201) && devices.TryGetValue(vrEvent.Index, out device))
                    device.AddEvent(vrEvent);
            }

            if (clock.Elapsed.TotalSeconds >= nextProgress)
            {
                Console.WriteLine(nextProgress + "/" + seconds + " seconds; devices seen: " + devices.Count);
                nextProgress += 5;
            }
            Thread.Sleep(15);
        }

        log("Headset connected=" + headsetConnected + "; SteamVR input available=" + inputSamples + "/" + totalSamples);
        if (devices.Count == 0) log("No SteamVR controller or generic tracker was connected during sampling.");
        foreach (var item in devices) log(item.Value.Summary(item.Key, legacy));
        if (actions != null) log(actions.Summary());
        return report.ToString();
    }
}
