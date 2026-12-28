---
title: Install and first contact
sidebar:
  order: 2
slug: v1.2.0/getting-started/install
---

Requires Python ≥ 3.10. The base install covers I²C and serial; the
`[cyphal]` extra adds pycyphal for Cyphal/serial and Cyphal/CAN. The
Cyphal DSDL ships vendored in the wheel, so the install is
self-contained.

With **uv**, on a Linux machine with glibc 2.35 or newer, x86_64 or aarch64.
On macOS and Windows the package has no library to reach a unit:

```sh
uv tool install 'aliensense-nxs[cyphal]==1.2.0'      # omit [cyphal] for an I2C-only install
```

With **pip**, from a release wheel:

```sh
python3 -m pip install './aliensense_nxs-<version>-py3-none-manylinux_2_35_aarch64.whl[cyphal]'
```

Verify:

```sh
nxs --version
```

## First contact

With the unit powered and the host wired to it (see the hardware
section for connectors), the first three commands are:

```sh
nxs probe
nxs upload iam20680 --param sample_rate=250
nxs stream
```

`probe` confirms the device answers. `upload` compiles a shipped driver
and loads it onto the VM. `stream` decodes live samples using the
device's self-description — SI units, no per-sensor host code.

Transport selection, addresses, and per-transport wiring are the
Integration & Operation Manual's first chapter; the manual ships with
the SDK release bundle.
