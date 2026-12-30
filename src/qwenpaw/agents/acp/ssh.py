# -*- coding: utf-8 -*-
"""OpenSSH stdio transport for an explicitly configured remote ACP agent."""

import os
import shlex
import shutil
from pathlib import Path

from ...config.config import ACPAgentConfig


class SSHLaunchError(Exception):
    """Expose a bounded diagnostic instead of arbitrary remote stderr."""

    def __init__(self, code: str):
        self.code = code
        super().__init__(code)


def ssh_invocation(
    config: ACPAgentConfig,
) -> tuple[str, list[str], dict[str, str]]:
    target = config.ssh
    if target is None:
        raise ValueError("Missing SSH target")
    # Never resolve the local executable from the selected project or a
    # runner-supplied PATH. Only the remote shell sees the saved argv.
    search = os.environ.get("PATH", os.defpath).split(os.pathsep)
    paths = os.pathsep.join(p for p in search if Path(p).is_absolute())
    executable = shutil.which("ssh", path=paths)
    if not executable or not Path(executable).is_absolute():
        raise SSHLaunchError("ssh_missing")
    # Windows OpenSSH exits before reading any options without PROGRAMDATA.
    env = {
        key: os.environ[key]
        for key in (
            "HOME",
            "SSH_AUTH_SOCK",
            "USER",
            "TMPDIR",
            "WINDIR",
            "PROGRAMDATA",
        )
        if key in os.environ
    }
    env.update(PATH=paths, SSH_ASKPASS_REQUIRE="never")
    remote = (
        f"cd {shlex.quote(target.cwd)} || exit 72; "
        f"exec {shlex.join([config.command, *config.args])}"
    )
    return (
        executable,
        [
            "-T",
            "-a",
            "-x",
            "-oBatchMode=yes",
            "-oStrictHostKeyChecking=yes",
            "-oUpdateHostKeys=no",
            "-oClearAllForwardings=yes",
            "-oPermitLocalCommand=no",
            "-oControlPath=none",
            "-oConnectTimeout=15",
            "--",
            target.host,
            remote,
        ],
        env,
    )
