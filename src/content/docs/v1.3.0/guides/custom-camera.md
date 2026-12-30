---
title: Custom cam personality
sidebar:
  order: 13
slug: v1.3.0/guides/custom-camera
---

Your own cam personality for the Sony IMX335 head, on a camera NXS Pod on link A of the NXS Hub on port `cam1`. `nxs` ships an `imx335` personality for this head, and you write your own, `my_cam`, to learn the steps. You write it with an AI coding agent and install it on your Jetson. You end with the head streaming on your Jetson, and `nxsd` brings it up at every boot. The sensor can also sit on your Jetson's camera connector with no NXS Hub and no NXS Pod, as step 4 shows.

## You need

* Your Jetson and the NXS Hub, set up as in [Getting started with the NXS Pod](../unboxing/).
* The IMX335 head on a camera NXS Pod, connected to link A in place of the sensor NXS Pod. Before you change the coax, take out every NXS Hub's supply, shut your Jetson down and take out its supply, as the [NXS Hub datasheet, §5.1](../../hub/datasheet/#51-power-sequencing) says. Then power your Jetson first, and every NXS Hub once it has started.
* The vendor's setting source, the FRAMOS driver `fr_imx335.c` with its mode tables `fr_imx335_mode_tbls.h`. They are in the `framosimaging/framos-jetson-drivers` repository at tag `l4t-r36.4.4`.
* The IMX335 datasheet, if you hold one. Without it, the skill reads the driver for both inputs. The skill never invents a register value, so it stops without the setting source.
* A workstation with Claude Code, git and Python 3.10 or newer with its `venv` module, the package `python3-venv` on Ubuntu.

## 1. Install the skill

```sh title="On your workstation"
git clone --depth 1 https://github.com/aliensense/nxs
mkdir -p ~/.claude/skills && cp -r nxs/skills/nxs-generate-personality ~/.claude/skills/
python3 -m venv ~/nxs-venv
source ~/nxs-venv/bin/activate
python3 -m pip install aliensense-nxs
nxs install camera sensor sony-imx
claude
```

`nxs install camera sensor sony-imx` installs what the check in step 2 needs. `camera` is the camera family, and `sensor` brings the port types that a head's program uses. `sony-imx` is the law family of Sony's image sensors, so leave it out for another maker's. The personality family comes with them.

On a fresh workstation it fetches the release and asks you to accept its license. It asks for your password to land the release's files under `/opt/aliensense` and to write the `nxsd` unit:

```
fetching https://github.com/aliensense/nxs/releases/download/vX.Y.Z/nxs-assets-X.Y.Z.tar.gz
…
Accept the license? [y/N] y
installed camera X.Y.Z
installed personality X.Y.Z
installed sensor X.Y.Z
installed sony-imx X.Y.Z
installed the assets X.Y.Z under /opt/aliensense
…
nxsd.service: written and enabled, and nxsd restarted on this install
```

On a Mac `nxs install camera sensor sony-imx` asks for your password too, then stops on `chown: root: illegal group name`, exit 1. The packages are installed by then, and this guide needs no more on your workstation. Go on with the next command.

pip installs the latest release, so if your Jetson runs another, install the version `nxs --version` prints there, `aliensense-nxs==X.Y.Z`. Start `claude` from the shell where the virtual environment is active. In its session, point the skill at the driver and name the personality. If you hold the datasheet, add its path to the line:

```
/nxs-generate-personality Sony IMX335 on a camera NXS Pod, from fr_imx335.c and fr_imx335_mode_tbls.h of framosimaging/framos-jetson-drivers at l4t-r36.4.4 — name it my_cam, do not copy the existing personality
```

```
nxs personality: my_cam — cam

  files     ./my_cam/my_cam.py · ./my_cam/my_cam.yaml
  tables    ./my_cam/my_cam_init.yaml · ./my_cam/my_cam_mode1_1920x1080_raw10.yaml · ./my_cam/my_cam_final.yaml
  family    sony_imx
…
```

The skill wrote the facts, the class and the driver's tables: one shared, one per mode, and the rows every mode ends on. It picked the `sony_imx` law family, since the IMX335's registers carry that family's names. For a camera on the connector, begin `configure()` with the part's software reset where it has one. Keep `probe()` to reads, since `nxs personality check` refuses a write there. Declare the embedded-data lines it emits in the capture rows ([Cam Personality Reference](../../reference/nxs-cam-personalities/)).

## 2. Check and compile

```sh title="On your workstation"
nxs personality check ./my_cam -o my_cam.nxs
```

```
personality my_cam: cam · framos,imx335 · 4 mode(s)
  probe presence: asserts the acknowledge alone
  ok — bench proof: a camera node of type framos,imx335, then nxs compose and nxs describe <port>
Compiled MyCam: 1229B bytecode, 7 parameters → 3139B entries image
…
  bytecode                                  1229 B of 4096 (30%)
  params                                       7 of 16
  descriptor trailer                        1632 B of 8192
Wrote my_cam.nxs: 3139B image
```

`4 mode(s)` counts every mode of the facts file, and the NXS Pod runs each mode that has a table. The `probe presence` line says the probe asserts the head's acknowledge alone, since no IMX335 register names the part. The `ok` line means nothing is wrong with the shape, and `-o` compiled the personality without a device. The program stays under its 4096-byte cap, and its descriptor trailer under its 8192-byte cap. Over either cap the compiler stops with `CompileError` and names the cap. Remove a whole mode then, never a row of a table, and compile again.

## 3. Install the personality

```sh title="On your workstation"
scp -r my_cam <user>@<jetson>:
```

```sh title="On your Jetson"
nxs install ./my_cam
```

```
installed my_cam (cam) into /opt/aliensense/personalities/my_cam; next: a camera node of type framos,imx335, then nxs compose and nxs describe <port>
```

The install asks for your password, since the personality store is root-owned. Your `my_cam` and the shipped `imx335` both describe the sensor `framos,imx335`. `nxs describe my_cam` prints your personality's parameters, its mode names among them.

## 4. Declare the camera

Your `/etc/aliensense/suite.yaml` declares the sensor NXS Pod. `nxs generate` writes a declaration only where none exists, so move that file aside and run it again:

```sh title="On your Jetson"
mv /etc/aliensense/suite.yaml ~/suite.yaml.sensor-pod
nxs generate
```

`generate` writes a declaration from what answers, with the camera NXS Pod on link A as `nxs-pod-cam1-a`. Open `/etc/aliensense/suite.yaml`. Set the camera node `camera-cam1-a` and its connection into the NXS Pod's head to these. A `camera-cam1-a` node that `generate` wrote gives way to yours:

```yaml
nxs: "1.3"
nodes:
  camera-cam1-a:
    type: framos,imx335
    parameters:
      mode: mode1_1920x1080_raw10
      fps: 30
connections:
  camera-cam1-a.csi:
    - nxs-pod-cam1-a.head
```

The `type` is the sensor's compatible, as the check's `bench proof` line names it. `my_cam` runs for it, since the personality you installed takes the shipped `imx335`'s place for this sensor. If the file names a Click that your camera NXS Pod does not carry, delete it as step 4 of [Getting started with the NXS Pod](../unboxing/#4-declare-and-compose) shows. Draw link A's frames into the `ros2` node:

```sh title="On your Jetson"
nxs generate --draw
```

`--draw` connects `host.cam1.frames.A` to `ros2.frames` and to the JPEG encoder `enc-cam1-a`, whose output feeds `ros2.frames` too. The file as it was stays beside it as `suite.yaml.before-draw`. Where `generate` drew link A already, the command prints `/etc/aliensense/suite.yaml: nothing to draw` and changes nothing.

For a camera on the connector, the file holds your Jetson, the camera and its topics. The camera's connector joins the host's connector directly, and the host offers the camera's frames as `cam1.frames`:

```yaml
nxs: "1.3"
nodes:
  host: {type: jetson}
  camera-cam1-a:
    type: framos,imx335
    parameters:
      mode: mode1_1920x1080_raw10
      fps: 30
  ros2: {type: ros2}
  enc-cam1: {type: encoder, parameters: {codec: jpeg}}
connections:
  camera-cam1-a.csi: [host.cam1]
  host.cam1.frames: [ros2.frames, enc-cam1.frames]
  enc-cam1.encoded: [ros2.frames]
```

`nxs compose` refuses a mode the personality does not name, and lists the modes it names. Apply the declaration:

```sh title="On your Jetson"
nxs compose
```

```
…
cam1: reboot needed
```

The line above `cam1: reboot needed` names the boot files that hold another boot table than the generation's. A camera this port has never booted with needs a boot table with its modes, so the port comes up only after a reboot:

```sh title="On your Jetson"
sudo reboot
```

## 5. Bring the sensor up

After the reboot `nxsd` brings the port up on its own and uploads `my_cam` to the NXS Pod.

```sh title="On your Jetson"
nxs describe cam1
```

```
cam1/A: framos,imx335 1920x1080 RAW10, up
cam1: NXS Hub maxim,max96792a
…
cam1 settled: <n> values of generation 1 (--json lists them)
```

Link A runs `framos,imx335` in the declared mode, and its state is `up`. `journalctl -u nxsd -b` shows the upload as a line with `uploading my_cam ... ok`.

Watch the picture from a terminal of your Jetson's desktop session. The declaration draws link A into `ros2`, so `nxsd`'s camera node holds link A, and `nxssrc` attaches to it. Install `gst-launch-1.0` and run the link into a window:

```sh title="On your Jetson"
sudo apt install -y gstreamer1.0-tools
gst-launch-1.0 nxssrc port=cam1 link=A ! videoconvert ! autovideosink
```

A colour cast in the picture means a wrong `pixel_phase` in the YAML. A stream that never locks means the mode's lane count or link rate in the YAML does not match its table.

## Next steps

* Do the same steps from a chat: [Custom cam personality with an AI agent](../custom-camera-mcp/).
* Look up the facts file's keys, the law families and the validation gates in the [Cam Personality Reference](../../reference/nxs-cam-personalities/).
* Look up the verbs of the Python class in the [Click Personality Reference §4.14](../../reference/nxs-click-personalities/).
