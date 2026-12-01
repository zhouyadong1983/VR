using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

public static partial class TrackerProbe
{
    // OpenVR v2.5.1, IVRInput_010. This action is scoped to this diagnostic.
    private const string ActionInterface = "FnTable:IVRInput_010";
    private const string TestActionSet = "/actions/ppguncheck";
    private const string TriggerAction = TestActionSet + "/in/trigger";
    private const string TriggerTravel = TestActionSet + "/in/trigger_value";
    private static readonly string[] SideButtons = { "grip", "menu", "thumb" };

    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    private delegate int SetManifest([In, MarshalAs(UnmanagedType.LPArray)] byte[] manifestPath);

    [UnmanagedFunctionPointer(CallingConvention.StdCall, CharSet = CharSet.Ansi)]
    private delegate int GetActionHandle(string path, ref ulong handle);

    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    private delegate int UpdateActions(ref ActiveActionSet set, uint size, uint count);

    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    private delegate int ReadDigitalAction(ulong handle, ref DigitalAction action, uint size, ulong source);

    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    private delegate int ReadAnalogAction(ulong handle, ref AnalogAction action, uint size, ulong source);

    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    private delegate int GetOrigins(ulong set, ulong action,
        [Out, MarshalAs(UnmanagedType.LPArray, SizeParamIndex = 3)] ulong[] origins, uint count);

    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    private delegate int ReadOriginInfo(ulong handle, ref OriginInfo origin, uint size);

    [StructLayout(LayoutKind.Explicit, Size = 32)]
    private struct ActiveActionSet
    {
        [FieldOffset(0)] public ulong Handle;
    }

    [StructLayout(LayoutKind.Explicit, Size = 24)]
    private struct DigitalAction
    {
        [FieldOffset(0)] public byte Active;
        [FieldOffset(8)] public ulong Origin;
        [FieldOffset(16)] public byte State;
        [FieldOffset(17)] public byte Changed;
    }

    [StructLayout(LayoutKind.Explicit, Size = 48)]
    private struct AnalogAction
    {
        [FieldOffset(0)] public byte Active;
        [FieldOffset(8)] public ulong Origin;
        [FieldOffset(16)] public float Travel;
    }

    [StructLayout(LayoutKind.Explicit, Size = 144)]
    private struct OriginInfo
    {
        [FieldOffset(8)] public uint DeviceIndex;
    }

    private sealed class ActionProbe
    {
        private readonly UpdateActions update;
        private readonly ReadDigitalAction read;
        private readonly ReadAnalogAction readAnalog;
        private readonly GetOrigins findOrigins;
        private readonly ReadOriginInfo readOrigin;
        private ActiveActionSet actionSet;
        private ulong trigger;
        private ulong triggerTravel;
        private readonly Dictionary<string, ulong> sideHandles = new Dictionary<string, ulong>();
        private int activeSamples;
        private int inactiveSamples;
        private int readErrors;
        private int lastError;
        private int down;
        private int up;
        private readonly SortedSet<uint> eventDevices = new SortedSet<uint>();

        public ActionProbe(IntPtr table, string path)
        {
            var load = Slot<SetManifest>(table, 0);
            var setHandle = Slot<GetActionHandle>(table, 1);
            var actionHandle = Slot<GetActionHandle>(table, 2);
            update = Slot<UpdateActions>(table, 4);
            read = Slot<ReadDigitalAction>(table, 5);
            readAnalog = Slot<ReadAnalogAction>(table, 6);
            findOrigins = Slot<GetOrigins>(table, 22);
            readOrigin = Slot<ReadOriginInfo>(table, 24);

            Check("SetActionManifestPath", load(Encoding.UTF8.GetBytes(Path.GetFullPath(path) + "\0")));
            Check("GetActionSetHandle", setHandle(TestActionSet, ref actionSet.Handle));
            Check("GetActionHandle", actionHandle(TriggerAction, ref trigger));
            actionHandle(TriggerTravel, ref triggerTravel);
            if (actionSet.Handle == 0 || trigger == 0)
                throw new InvalidOperationException("SteamVR returned an empty action handle.");
            foreach (string name in SideButtons)
            {
                ulong handle = 0;
                if (actionHandle(TestActionSet + "/in/" + name, ref handle) == 0 && handle != 0)
                    sideHandles.Add(name, handle);
            }
        }

        private static void Check(string operation, int error)
        {
            if (error != 0) throw new InvalidOperationException(operation + " returned SteamVR Input error " + error + ".");
        }

        public uint ResolveDevice(ulong origin)
        {
            if (origin == 0) return uint.MaxValue;
            var info = new OriginInfo();
            return readOrigin(origin, ref info, 144) == 0 ? info.DeviceIndex : uint.MaxValue;
        }

        public int Update()
        {
            return update(ref actionSet, 32, 1);
        }

        public int ReadTrigger(out DigitalAction state)
        {
            state = new DigitalAction();
            return read(trigger, ref state, 24, 0);
        }

        public bool ReadTravel(out AnalogAction state)
        {
            state = new AnalogAction();
            return triggerTravel != 0 && readAnalog(triggerTravel, ref state, 48, 0) == 0 &&
                state.Active != 0 && !float.IsNaN(state.Travel) && !float.IsInfinity(state.Travel);
        }

        public bool? ReadSideButton(string name, uint tracker)
        {
            ulong handle;
            if (!sideHandles.TryGetValue(name, out handle)) return null;
            var state = new DigitalAction();
            if (read(handle, ref state, 24, 0) != 0 || state.Active == 0 ||
                ResolveDevice(state.Origin) != tracker) return null;
            return state.State != 0;
        }

        public void Sample()
        {
            var state = new DigitalAction();
            int error = Update();
            if (error == 0) error = ReadTrigger(out state);
            if (error != 0)
            {
                lastError = error;
                readErrors++;
                return;
            }
            if (state.Active == 0)
            {
                inactiveSamples++;
                return;
            }

            activeSamples++;
            if (state.Changed == 0) return;
            if (state.State != 0) down++;
            else up++;
            uint device = ResolveDevice(state.Origin);
            if (device != uint.MaxValue) eventDevices.Add(device);
        }

        public int ReadBoundDevices(SortedSet<uint> devices, bool travel = false)
        {
            ulong handle = travel ? triggerTravel : trigger;
            if (handle == 0) return 0;
            var origins = new ulong[16];
            int error = findOrigins(actionSet.Handle, handle, origins, (uint)origins.Length);
            if (error == 0)
            {
                foreach (ulong origin in origins)
                {
                    uint device = ResolveDevice(origin);
                    if (device != uint.MaxValue) devices.Add(device);
                }
            }
            return error;
        }

        public string Summary()
        {
            var bindingDevices = new SortedSet<uint>();
            int error = ReadBoundDevices(bindingDevices);
            return "SteamVR action: active-samples=" + activeSamples + ", inactive-samples=" + inactiveSamples +
                ", trigger-down=" + down + ", trigger-up=" + up +
                ", input-errors=" + readErrors + ", last-error=" + lastError +
                "\n  bound-device-indexes=" + DeviceIndexes(bindingDevices) + ", origins-error=" + error +
                ", event-device-indexes=" + DeviceIndexes(eventDevices);
        }

        private static string DeviceIndexes(SortedSet<uint> devices)
        {
            return devices.Count == 0 ? "none" : String.Join(",", devices);
        }
    }
}
