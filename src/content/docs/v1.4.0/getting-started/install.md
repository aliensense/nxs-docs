---
title: Install and first contact
sidebar:
  order: 2
slug: v1.4.0/getting-started/install
---

The host tool needs Python 3.10 or later. Its package on PyPI is `aliensense-nxs`, and the command it installs is `nxs`. It reaches an NXS Pod over I2C, Cyphal/serial and Cyphal/CAN once `nxs install` has added the library for it.

## On a camera host

A Jetson needs JetPack 7.2.1 for this release. Install the tool with `pipx`, then install the release's node packages and the camera kernel package:

```sh
sudo apt update && sudo apt install -y pipx
pipx install --force --system-site-packages --pip-args=--upgrade 'aliensense-nxs[cyphal]'
nxs install
```

`pipx` puts the command in `~/.local/bin`. Log out and back in, then check the install:

```sh
nxs --version
```

```
nxs 1.4.0 (v1.4.0-0-ge8d2d7ce5)
```

The [Integration & Operation Manual](../../reference/nxs-integration-manual/) carries every step with its output in its Quick start chapter. Its Host platform setup chapter covers each host, a Modalix among them, and NVIDIA's camera hotfix, which each camera port of a Jetson needs. On a host that ran an earlier release, begin with its section 3.7. With no network, `nxs install --from <directory>` installs from the release's unpacked offline bundle.

## On a development machine

With `uv`, on a Linux machine with glibc 2.35 or later, x86_64 or aarch64, such as Ubuntu 22.04:

```sh
uv tool install 'aliensense-nxs[cyphal]'
nxs install personality pod iam20680
```

`nxs install` adds the library that reaches an NXS Pod, and the Click personalities you name. With no name it installs every node of the release. The `cyphal` extra adds the serial port autodetect. Leave it out for an I2C-only install.

On macOS and Windows the package has no such library, so the tool reaches no NXS Pod there.

## First contact

With an NXS Pod powered and connected to the host, three commands make first contact:

```sh
nxs describe
nxs run upload iam20680 --param sample_rate=250
nxs run view
```

`describe` reads what the pod serves. `run upload` compiles a shipped personality and loads it into the pod. `run view` prints live samples in SI units, decoded from the pod's own description of its fields.

With no node named, `run` addresses the pod that the transport flags reach. The default transport is I2C. The flags `-t`, `-b` and `-p` choose the transport, the I2C bus and the port for one command.

A camera rig is declared in one `suite.yaml` and brought up by `nxs compose`. The manual's Suite provisioning chapter covers it, and the [WireSolver guide](../../guides/wiresolver/) explains the model.
