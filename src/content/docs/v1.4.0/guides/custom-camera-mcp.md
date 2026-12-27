---
title: Custom cam personality with an AI agent
sidebar:
  order: 18
slug: v1.4.0/guides/custom-camera-mcp
---

Your own cam personality `mycam` for the Sony IMX335 head, on a camera NXS Pod on link A of the NXS Hub on `cam1`. You bring it up from a chat with an AI agent. You install the personality and compose the declaration at a terminal on your Jetson, since both ask for your password. The steps are for a Jetson and do not cover a SiMa.ai Modalix.

## You need

* Your Jetson, the NXS Hub, the IMX335 camera NXS Pod and the FRAMOS driver, as in [Custom cam personality](../custom-camera/).
* A declaration of the camera NXS Pod as `nxs-pod-cam1-a`, written by `nxs generate` as [Custom cam personality](../custom-camera/) shows.
* The cam personality skill and `nxs` on your workstation, installed as in [Custom cam personality](../custom-camera/).
* Claude Code on your workstation, connected to `nxs` on your Jetson as in [NVIDIA Jetson deployment with an AI agent](../deploy-jetson-mcp/).

## 1. Write the personality in Claude Code

```
/nxs-generate-personality Sony IMX335 on a camera NXS Pod, from fr_imx335.c and fr_imx335_mode_tbls.h of framosimaging/framos-jetson-drivers at l4t-r36.4.4 — name it mycam, do not copy the existing personality
```

The skill writes the `mycam/` directory, compiles it and prints its report card. Copy the directory to your Jetson:

```sh title="On your workstation"
scp -r mycam <user>@<jetson>:
```

## 2. Check, compile and install at the terminal

```sh title="On your Jetson"
nxs personality check ./mycam -o mycam.nxs
```

```
personality mycam: cam · framos,imx335 · 4 mode(s)
  probe presence: asserts the acknowledge alone
  ok — bench proof: a camera node of type framos,imx335, then nxs compose and nxs describe <port>
…
```

`probe presence` says the probe asserts the head's acknowledge alone, since no IMX335 register names the part. `ok` means the shape is sound and the program fits the NXS Pod's caps. The install asks for your password:

```sh title="On your Jetson"
nxs install ./mycam
```

```
installed mycam (cam) into /opt/aliensense/personalities/mycam; next: a camera node of type framos,imx335, then nxs compose and nxs describe <port>
```

## 3. Declare the camera

On your Jetson, set the camera node and its connection into the NXS Pod's head in `/etc/aliensense/suite.yaml`:

```yaml
nxs: "1.4"
nodes:
  camera-cam1-a:
    type: framos,imx335
    parameters:
      mode: mode1_1920x1080_raw10
      fps: 30
connections:
  camera-cam1-a.csi: [nxs-pod-cam1-a.head]
```

`mycam` runs for `framos,imx335`, since the personality you installed takes the shipped `imx335`'s place for this sensor. Draw link A's frames into the `ros2` node and the JPEG encoder `enc-cam1-a`:

```sh title="On your Jetson"
nxs generate --draw
```

The file as it was stays beside it as `suite.yaml.before-draw`. Where `suite.yaml` is a link, the file it names stays as it was, and no copy is made. Where link A is drawn already, the command prints `/etc/aliensense/suite.yaml: nothing to draw`. Apply the declaration at the terminal:

```sh title="On your Jetson"
nxs compose
```

`nxs compose` asks for your password for the boot table it writes under `/boot`, which the agent's `compose` cannot answer. Reboot with `sudo reboot`, then ask the agent what changed:

```
I declared framos,imx335 with mycam installed on cam1 link A in mode1_1920x1080_raw10 at 30 fps and composed it. Tell me what changed.
```

```
…
the boot table is installed, and cam1/A is up with framos,imx335 at 1920x1080 RAW10.
```

## 4. Check the port

```
Is cam1 up as declared, and does the NXS Pod run mycam?
```

```
…
cam1/A is up with framos,imx335 at 1920x1080 RAW10, and NXS Pod nxs-pod-cam1-a runs mycam.
```

## Next steps

* Do the same steps by hand, with the output nxs prints: [Custom cam personality](../custom-camera/).
* See what each tool touches and when it refuses, with worked prompts, in the [MCP Tool Reference](../../reference/nxs-mcp/).
* Read the cause of a line `nxs` prints, and the command that follows it: [Troubleshooting](../../reference/nxs-integration-manual/#6-troubleshooting).
