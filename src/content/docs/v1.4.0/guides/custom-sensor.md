---
title: Custom click personality
sidebar:
  order: 12
slug: v1.4.0/guides/custom-sensor
---

Your own click personality for an IAM-20680 Click, a six-axis IMU, on the NXS Pod at link A of `cam1`. A Claude Code skill writes it from the datasheet. You end with the NXS Pod running it from your declaration, with a calibration solved with it.

## You need

* A Jetson set up with the [NVIDIA Jetson deployment guide](../deploy-jetson/), its NXS Hub and NXS Pod as [Getting started with the NXS Pod](../unboxing/) leaves them.
* An IAM-20680 Click, to replace the FXOS8700 Click.
* A workstation with Claude Code, git and Python 3.10 or newer with its `venv` module, the package `python3-venv` on Ubuntu.

## 1. Swap the Click

Your declaration draws the NXS Pod's samples into the `ros2` node, so `nxsd` runs the NXS Pod's sample bridge. The NXS Pod's sample queue has one consumer, and this guide reads it with `nxs run view`. Delete the `ros2` node and the connection that feeds it from `/etc/aliensense/suite.yaml`, these four lines:

```yaml
  ros2:
    type: ros2
  nxs-pod-cam1-a.samples:
  - ros2.records
```

Apply the file while the FXOS8700 Click is still on:

```sh title="On your Jetson"
nxs compose
```

The compose prints `cam1: up, generation <N>` for the port, then the NXS Pod's report. A generation that draws no samples of the NXS Pod ends its bridge, so `nxs run view` is the queue's one consumer.

Pull the NXS Hub's power lead, swap the FXOS8700 Click on the Shuttle for the IAM-20680 Click, and connect the lead again. Your Jetson may stay on for a Click. If `nxs describe cam1` shows the port down after half a minute, run `nxs up cam1`. The NXS Pod's LED then blinks fast, four times a second, since the FXOS8700 personality in the NXS Pod's `CLICK` socket finds no sensor. Your `suite.yaml` still names `fxos8700`, so `nxs describe` reports drift until step 5.

```sh title="On your Jetson"
nxs generate
```

```
…
kept /etc/aliensense/suite.yaml; next: nxs compose
```

`generate` keeps your `suite.yaml`, which still names `fxos8700`, and writes what answers to `/etc/aliensense/hardware.yaml` beside it. Leave both files as they are. In step 5 you name your own personality in `suite.yaml`.

## 2. Generate the personality

```sh title="On your workstation"
git clone --depth 1 https://github.com/aliensense/nxs
mkdir -p ~/.claude/skills && cp -r nxs/skills/nxs-generate-personality ~/.claude/skills/
python3 -m venv ~/nxs-venv
source ~/nxs-venv/bin/activate
python3 -m pip install --upgrade aliensense-nxs
nxs install sensor
claude
```

`nxs install sensor` fetches the release, prints its license and asks you to accept it. It installs the sensor family's wheel with the personality family it builds on, one line each. It prints how many wheels it installs, then one line for each. It then asks for your password to land the release's assets under `/opt/aliensense`. Last, it writes the `nxsd` service on your workstation, enables it and restarts it:

```
fetching https://github.com/aliensense/nxs/releases/download/vX.Y.Z/nxs-assets-X.Y.Z.tar.gz
…
Accept the license? [y/N] y
…
installing 2 wheels
installed personality X.Y.Z
installed sensor X.Y.Z
…
installed the assets X.Y.Z under /opt/aliensense
…
nxsd.service: written and enabled, and nxsd restarted on this install
```

The two families are installed before the assets land. A workstation with no `systemctl` stops the last step on `nxs install: nxsd-unit: this machine has no systemctl, which the act runs`, exit 1. Go on after it, since this guide needs no `nxsd` on your workstation.

On a Mac `nxs install sensor` asks for your password too, then stops on `chown: root: illegal group name`, exit 1. The packages are installed by then, and this guide needs no more on your workstation. Go on with the next command.

In a script with no terminal, `nxs install sensor --yes` accepts the license.

pip installs the latest release, so if `nxs --version` on your Jetson prints another, install that one, `aliensense-nxs==X.Y.Z`. Start `claude` from the shell where the virtual environment is active. The skill writes the personality's Python and YAML files into the directory where you started `claude`, in about ten minutes. In the Claude Code session, give it the Click's product page and a name:

```
/nxs-generate-personality https://www.mikroe.com/6dof-imu-9-click — name it my_imu, do not copy the existing personality
```

```
nxs personality: my_imu
…
```

```sh title="On your workstation"
ls my_imu
```

```
my_imu.py	my_imu.yaml
```

```sh title="On your workstation"
nxs personality check ./my_imu
```

```
personality my_imu: click · parameters sample_rate, accel_fs, gyro_fs, accel_bw, gyro_bw, orientation
  probe id: asserts 0x75 = 0xA9
  ok — bench proof: nxs <nxs-pod> run upload my_imu, then the validation contract
```

`probe id` names the WHO\_AM\_I value the probe checks. `ok` means the two files agree and compile for every bus. Only the bench in step 3 proves the readings.

## 3. Run it

```sh title="On your workstation"
scp -r my_imu <user>@<jetson>:
```

```sh title="On your Jetson"
nxs run upload ./my_imu/my_imu.py --param sample_rate=200 accel_fs=8
```

```
note: NXS Pod 'nxs-pod-cam1-a' is suite-managed — this change reverts on `nxs compose`; keep it with `nxs generate --freeze`
Compiled MyImu: 104B bytecode, 8 parameters → 1643B loop image
Uploaded and running.
```

```sh title="On your Jetson"
nxs run view --count 5
```

```
Streaming MyImu — 7 fields, 14B/sample, every_nth=1 (ctrl-C to stop)

                                         accel_x     accel_y     accel_z        temp      gyro_x      gyro_y      gyro_z
                                         (m/s^2)     (m/s^2)     (m/s^2)        (°C)     (rad/s)     (rad/s)     (rad/s)
[     - Hz] n= 4995 ts=2496318244          -9.51      0.8619      -1.951       31.72   0.0004874   0.0005859  -0.0004714
[ 199.6 Hz] n= 4996 ts=2496323255         -9.529      0.8356      -1.944       31.73    0.001553  -0.0004794  -0.0004714
…
```

The sensor's own clock paces the samples, so your 200 Hz reads 199.6 Hz. `--units si` prints the temperature in the kelvin the NXS Pod serves. Leave the NXS Pod still, run the shipped `iam20680` personality with the same parameters, and compare the two streams:

```sh title="On your Jetson"
nxs run upload iam20680 --param sample_rate=200 accel_fs=8
nxs run view --count 5
```

```
…
                                         accel_x     accel_y     accel_z        temp      gyro_x      gyro_y      gyro_z
                                         (m/s^2)     (m/s^2)     (m/s^2)        (°C)     (rad/s)     (rad/s)     (rad/s)
[     - Hz] n= 1833 ts=2620042466       -0.09577     -0.1389        10.1       31.71    -0.03409   -0.007457   -0.004261
…
```

The two streams agree within noise. If you calibrated this NXS Pod before, run `nxs run calibrate reset` first, since a solve shifts only its own personality's columns. The validation contract in the [Click Personality Reference](../../reference/nxs-click-personalities/#3-the-validation-contract) lists everything to compare.

## 4. Add a field

This step is an exercise in the Python class, and step 5 goes on with `my_imu`. This version reads only the accelerometer and sets a `clipped` flag on the NXS Pod when an axis hits its rail. Save it on your Jetson as `my_accel.py`:

```python
from nxs.sensor import RegisterClickPersonality, Sample


class MyAccel(RegisterClickPersonality):
    """IAM-20680, accelerometer only, with an on-device clip flag."""
    PROBE_STRENGTH = "id"

    BUSES = ('i2c',)
    I2C_ADDRS = [0x68, 0x69]
    WHO_AM_I_REG = 0x75
    WHO_AM_I_VALUES = [0xA9]
    ACCEL_FS = {2: 0x00, 4: 0x08, 8: 0x10, 16: 0x18}
    ACCEL_BASE_SCALE = 9.80665 / 32768.0
    RAIL = 32767

    def __init__(self):
        super().__init__()
        self._read_responses = {self.WHO_AM_I_REG: [self.WHO_AM_I_VALUES[0]]}

    def probe(self):
        who = self.read(self.WHO_AM_I_REG)
        assert who in self.WHO_AM_I_VALUES

    def configure(self, config):
        self.declare_parameter('sample_rate', [50, 100, 200, 500], 200, unit='Hz')
        self.declare_parameter('accel_fs', [2, 4, 8, 16], 8, unit='g')
        sample_rate = config.get('sample_rate', 200)
        accel_fs = config.get('accel_fs', 8)
        self.write(0x6B, 0x80)
        self.sleep_ms(200)
        self.write(0x6B, 0x01)
        self.sleep_ms(70)
        self.write(0x19, 1000 // sample_rate - 1, param=('sample_rate', sample_rate))
        self.write(0x1A, 0x01)
        self.write(0x1C, self.ACCEL_FS[accel_fs], param=('accel_fs', accel_fs))
        self.write(0x1D, 0x07)
        self.write(0x37, 0x00)
        self.write(0x38, 0x01)
        self.set_output([
            {'name': 'accel_x', 'scale': self.ACCEL_BASE_SCALE, 'scale_param': 'accel_fs'},
            {'name': 'accel_y', 'scale': self.ACCEL_BASE_SCALE, 'scale_param': 'accel_fs'},
            {'name': 'accel_z', 'scale': self.ACCEL_BASE_SCALE, 'scale_param': 'accel_fs'},
            {'name': 'clipped', 'type': 'uint8', 'scale': 1.0, 'unit': ''},
        ])
        self.set_sample_size(7)

    @RegisterClickPersonality.measure_loop(trigger='drdy')
    def measure(self):
        ax = self.read(0x3B, 2, signed=True)
        ay = self.read(0x3D, 2, signed=True)
        az = self.read(0x3F, 2, signed=True)
        clipped = 0
        if ax >= self.RAIL:
            clipped = 1
        if ax <= -self.RAIL:
            clipped = 1
        if ay >= self.RAIL:
            clipped = 1
        if ay <= -self.RAIL:
            clipped = 1
        if az >= self.RAIL:
            clipped = 1
        if az <= -self.RAIL:
            clipped = 1
        return Sample(accel_x=ax, accel_y=ay, accel_z=az, clipped=clipped)
```

The YAML facts file names the two parameters `configure` declares. Their indices on the NXS Pod follow the order of the `declare_parameter` calls, so never reorder them. Save it as `my_accel.yaml` next to `my_accel.py`:

```yaml
meta:
  personality: my_accel
params:
  - {name: sample_rate, values: [50, 100, 200, 500], default: 200, unit: Hz}
  - {name: accel_fs, values: [2, 4, 8, 16], default: 8, unit: g}
```

```sh title="On your Jetson"
nxs run upload ./my_accel.py
```

```
note: NXS Pod 'nxs-pod-cam1-a' is suite-managed — this change reverts on `nxs compose`; keep it with `nxs generate --freeze`
Compiled MyAccel: 246B bytecode, 4 parameters → 1237B loop image
Uploaded and running.
```

```sh title="On your Jetson"
nxs describe nxs-pod-cam1-a
```

```
nxs-pod-cam1-a: aliensense,nxs: NXS Pod
…
  parameters: the NXS Pod's own, read from a live NXS Pod
…
```

While `nxsd` runs, the NXS Pod's node lists its ports, pins and programs. Its `parameters` line says the NXS Pod serves its own values live. The view lists the four fields MyAccel streams:

```sh title="On your Jetson"
nxs run view --count 5
```

```
Streaming MyAccel — 4 fields, 7B/sample, every_nth=1 (ctrl-C to stop)

                                         accel_x     accel_y     accel_z     clipped
                                         (m/s^2)     (m/s^2)     (m/s^2)          ()
...
```

While the NXS Pod lies still, `clipped` reads 0 and the rows are about 5000 µs apart in `ts`, the default 200 Hz. A drop or a hard knock takes an axis to its ±8 g rail for a few milliseconds, and `clipped` reads 1.

## 5. Declare it

The personality store is root-owned, so the install asks for your password:

```sh title="On your Jetson"
nxs install ./my_imu
```

```
installed my_imu (click) into /opt/aliensense/personalities/my_imu; next: nxs <nxs-pod> run upload my_imu
```

Once it is installed, the declaration can name `my_imu`. To keep your own file, give `click-nxs-pod-cam1-a` the `type` and `parameters` of `click-imu-a` below, and read `nxs-pod-cam1-a` for `imu-a`. Otherwise replace the content of `/etc/aliensense/suite.yaml` with:

```yaml
nxs: "1.4"
nodes:
  host: {type: jetson}
  nxs-hub-cam1:
    type: 'maxim,max96792a'
    parameters: {csi_lanes: 2}
  imu-a:
    type: nxs-pod
    parameters: {alias: 0x32, door: 0x33}
  ser-cam1-a: {type: 'maxim,max96793'}
  click-imu-a:
    type: my_imu
    parameters: {sample_rate: 200, accel_fs: 8}
connections:
  nxs-hub-cam1.csi: [host.cam1]
  imu-a.ser: [ser-cam1-a.csi]
  ser-cam1-a.gmsl: [nxs-hub-cam1.gmsl.A]
  click-imu-a.mikrobus: [imu-a.mikrobus]
```

The file draws no samples, so `nxsd` runs no sample bridge and step 6 reads the NXS Pod with `nxs run view`.

```sh title="On your Jetson"
nxs compose
```

```
…
cam1: up, generation <N>
…
```

The NXS Pod rides link A of the NXS Hub on `cam1`, so the compose brings the port up first. The NXS Pod's report follows the port's line, and a failure in it fails the compose.

```sh title="On your Jetson"
nxs describe
```

```
declaration: IN TUNE
…
```

`IN TUNE` means every value in the file is one your hardware offers, and `imu-a` runs `my_imu`.

## 6. Calibrate

Set your personality's `orientation`, one of 24 named rotations, to how the NXS Pod sits on the machine, here 90 degrees about its vertical axis:

```sh title="On your Jetson"
nxs imu-a run view --count 3
nxs imu-a set orientation=YAW_90
```

```
orientation: 0 → 1
note: NXS Pod 'imu-a' is suite-managed — this change reverts on `nxs compose`; keep it with `nxs generate --freeze`
```

The codes are 0 for `NONE` and 1 for `YAW_90`. The note means the next `nxs compose` puts the declared value back. A `set` lasts until the NXS Pod reboots, so to keep it, write `orientation: YAW_90` in the `parameters` of `click-imu-a` and run `nxs compose`. Put the NXS Pod down and leave it still while it measures the gyro bias:

```sh title="On your Jetson"
nxs imu-a run calibrate gyro
```

```
hold still — the device is measuring gyro bias
━━━━━━━━━━ 100%
✓ applied on-device
```

The wizard applies a fit only when both check poses land within 3 % of one g, and otherwise you run it again. The NXS Pod keeps a fit across personalities but applies it only under the one its tag names. Hold the NXS Pod still in each of the eight poses the wizard lists, in any order, and move it only between poses:

```sh title="On your Jetson"
nxs imu-a run calibrate accel
```

```
…
solve: scale (0.9995, 0.9999, 0.9975), offset (-0.067, -0.141, +0.234) m/s^2, check poses 1.58% off g
✓ applied (tag MyImu)
```

```sh title="On your Jetson"
nxs imu-a run calibrate show
```

```
orientation  YAW_90
accel  solved    active (MyImu)
gyro   solved    active (MyImu)
…
```

Both fits are applied and unsaved, so a power-cycle drops them. Write them into the NXS Pod's saved record:

```sh title="On your Jetson"
nxs imu-a run save
```

```
✓ saved
```

Every bring-up of the NXS Pod applies this calibration. To drop an unsaved fit instead, run `nxs imu-a run discard`, which restores the saved record.

```sh title="On your Jetson"
nxs imu-a run view --count 3
```

```
Streaming MyImu — 7 fields, 14B/sample, every_nth=1 (ctrl-C to stop)

                                         accel_x     accel_y     accel_z        temp      gyro_x      gyro_y      gyro_z
                                         (m/s^2)     (m/s^2)     (m/s^2)        (°C)     (rad/s)     (rad/s)     (rad/s)
[     - Hz] n=52208 ts=264627343         0.07728    -0.03631        9.84       33.15    0.002735  -0.0001918   -0.001044
…
```

Flat on the bench, `accel_z` reads about 9.81 m/s² and the gyroscope only its noise, a few thousandths of a rad/s.

To publish the samples on ROS 2, add the node `ros2: {type: ros2}` and the connection `imu-a.samples: [ros2.records]` to the file. Run `nxs compose`, and `nxsd` runs the NXS Pod's sample bridge. Leave that connection out while you read the NXS Pod with `nxs run view`.

## Next steps

* Write a cam personality of your own for a head, here the IMX335: [Custom cam personality](../custom-camera/).
* Run the same steps from a chat: [Custom click personality with an AI agent](../custom-sensor-mcp/).
* Read the cause of a line `nxs` prints, and the command that follows it: [Troubleshooting](../../reference/nxs-integration-manual/#6-troubleshooting).
