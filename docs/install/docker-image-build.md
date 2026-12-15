---
summary: "Build notes for the OpenClaw Docker image: optional browser, pinned Python 3.13 and uv, Langfuse skill, and version pinning"
read_when:
  - You are building the gateway Docker image with the optional browser
  - You are bumping the pinned Python version in the Dockerfile
  - A container vulnerability scan reports Python, pip, or wheel findings
title: "Docker image build"
---

This page covers build-time details of the gateway image defined in the repository `Dockerfile`. For running the gateway in Docker, see [Docker](/install/docker).

## Build command

```bash
# Optional browser install: Chromium and Xvfb for browser automation
docker build --build-arg OPENCLAW_INSTALL_BROWSER=1 -t openclaw:local .
```

`OPENCLAW_INSTALL_BROWSER` is a build arg, not a runtime environment variable. Unless it is non-empty at `docker build` time, Chromium and Xvfb are not installed, and setting it on `docker run` has no effect.

| Build path                | How to pass it                                                                                               |
| ------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `docker build`            | `--build-arg OPENCLAW_INSTALL_BROWSER=1`                                                                     |
| `docker compose build`    | Set `build.args.OPENCLAW_INSTALL_BROWSER: "1"` in the compose file. The default `build: .` does not pass it. |
| `scripts/docker/setup.sh` | `export OPENCLAW_INSTALL_BROWSER=1` before running it; the script forwards the variable as a build arg.      |

## Verify a built image

| Check                                | Expected                                                      |
| ------------------------------------ | ------------------------------------------------------------- |
| `ls /home/node/.cache/ms-playwright` | A `chromium-*` directory                                      |
| `python3 --version`                  | The pinned 3.13.x (`/usr/local/bin/python3` -> `/opt/python`) |
| `pip --version` and `pip show wheel` | Current pip and wheel 0.46.2 or newer                         |
| `uv --version`                       | The pinned uv version                                         |
| `ls /app/skills/langfuse`            | `SKILL.md`                                                    |

## Pinned versions

| Build arg           | Purpose                                                        | Update together with                                                                        |
| ------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `PYTHON_VERSION`    | Python 3.13 compiled from source in `python-build`             | `PYTHON_SHA256`                                                                             |
| `OPENCLAW_UV_IMAGE` | uv binary, copied from the pinned `ghcr.io/astral-sh/uv` image | Tag and digest together (`docker buildx imagetools inspect ghcr.io/astral-sh/uv:<version>`) |

Each hash is the `sha256sum` of the downloaded file, and the build fails on a mismatch. Python 3.13.4 or newer is required for the CVE-2025-4517 tarfile fix.

## Fork build additions

| Addition             | Where                                                                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Langfuse skill       | `langfuse-skill` stage sparse-clones `skills/langfuse` from the Langfuse skills repository into `/app/skills/langfuse`.                                 |
| `OUTPUT_SOURCE_MAPS` | `--build-arg OUTPUT_SOURCE_MAPS=1 --target build` makes tsdown emit source maps for the security scan scope tooling. The final image still strips them. |
| pnpm fetch retries   | `network-concurrency 3` and `fetchRetry*` settings for slow or filtered networks.                                                                       |
| Node user `.bashrc`  | Downloaded from a pinned gist revision; adds `LANG=C.UTF-8` and an `ls` color alias for interactive shells.                                             |

## Python in the image

The image carries one Python: the pinned 3.13 build.

- Debian trixie's `python3` is 3.13.5. Version-based scanners (Black Duck) flag it, so the fork removes `python3` from the upstream runtime apt line instead of keeping a second interpreter on disk.
- The interpreter is compiled in the disposable `python-build` stage (`--prefix=/opt/python`, `--enable-optimizations`), so compilers never reach the runtime image. The runtime stage copies `/opt/python`, installs the matching shared libraries, and links `python3`, `python3.13`, `pip3`, and `pip3.13` into `/usr/local/bin` (plus `/usr/bin/python3` for scripts with a hard-coded path).
- The runtime stage fails the build if `ssl`, `sqlite3`, `readline`, `ctypes`, `lzma`, `bz2`, `uuid`, `zlib`, `curses`, `pyexpat`, or `dbm.gnu` cannot be imported.
- `OPENCLAW_IMAGE_PIP_PACKAGES` keeps working: it runs `python3 -m pip ... --break-system-packages` against the pinned interpreter.
- uv is copied from a pinned image; there is no `curl | sh` step.

The first build compiles Python and takes several minutes; later builds reuse the Docker layer cache.

## Vulnerability scan notes

| Finding                          | Status                                                                                                                                                      |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CVE-2025-4517 (tarfile)          | Fixed by the pinned Python version                                                                                                                          |
| CVE-2026-24049 (wheel)           | Fixed by upgrading wheel to 0.46.2 or newer during the build                                                                                                |
| CVE-2018-20225 (pip)             | No upstream fix. It only affects `--extra-index-url`; use `--index-url`, or uv with an explicit index, for private packages.                                |
| Findings on Debian Python 3.13.5 | The apt `python3` is not installed, so these findings should not appear. If one does, check that the apt line in the runtime stage does not list `python3`. |
