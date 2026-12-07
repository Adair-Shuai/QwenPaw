# -*- coding: utf-8 -*-
"""qwenpaw uninstall — remove the QwenPaw environment and CLI wrapper."""

from __future__ import annotations

import os
import shutil
import re
from pathlib import Path

import click

from ..constant import WORKING_DIR

# Directories created by the installer (relative to WORKING_DIR).
_INSTALLER_DIRS = ("venv", "bin")

# Shell profiles to clean up.
_SHELL_PROFILES = (
    Path.home() / ".zshrc",
    Path.home() / ".bashrc",
    Path.home() / ".bash_profile",
)


def _remove_path_entry(profile: Path) -> bool:
    """
    Remove QwenPaw PATH lines from a shell profile. Returns True if changed.
    """
    if not profile.is_file():
        return False
    text = profile.read_text()
    # Remove the "# QwenPaw" comment line and the export PATH line
    cleaned = re.sub(
        r"\n?# QwenPaw\nexport PATH=\"\$HOME/\.qwenpaw/bin:\$PATH\"\n?",
        "\n",
        text,
    )
    if cleaned == text:
        return False
    profile.write_text(cleaned)
    return True


def _remove_windows_bin(directory: Path) -> None:
    import ntpath
    import winreg

    target = ntpath.normcase(ntpath.normpath(str(directory)))
    try:
        with winreg.OpenKey(
            winreg.HKEY_CURRENT_USER,
            "Environment",
            0,
            winreg.KEY_QUERY_VALUE | winreg.KEY_SET_VALUE,
        ) as key:
            raw, kind = winreg.QueryValueEx(key, "Path")
            entries = raw.split(";")
            remaining = [
                entry
                for entry in entries
                if ntpath.normcase(ntpath.normpath(entry.strip().strip('"')))
                != target
            ]
            if len(remaining) != len(entries):
                winreg.SetValueEx(key, "Path", 0, kind, ";".join(remaining))
    except FileNotFoundError:
        pass


@click.command("uninstall")
@click.option(
    "--purge",
    is_flag=True,
    help="Also remove all data (config, chats, models, etc.)",
)
@click.option("--yes", is_flag=True, help="Do not prompt for confirmation")
@click.option(
    "--previous-path-root",
    multiple=True,
    type=click.Path(path_type=Path),
    help="Remove a former install root's bin from the Windows user PATH.",
)
def uninstall_cmd(
    purge: bool,
    yes: bool,
    previous_path_root: tuple[Path, ...],
) -> None:
    """Remove QwenPaw environment, CLI wrapper, and shell PATH entries."""
    if previous_path_root and os.name != "nt":
        raise click.UsageError(
            "--previous-path-root applies only to the Windows user PATH",
        )
    wd = WORKING_DIR
    install_root = (
        Path(os.environ.get("QWENPAW_HOME") or Path.home() / ".qwenpaw")
        .expanduser()
        .resolve()
    )

    if purge:
        click.echo(f"This will remove ALL QwenPaw data in {wd}")
    else:
        click.echo(
            "This will remove the QwenPaw Python environment and CLI wrapper.",
        )
        click.echo(f"Your configuration and data in {wd} will be preserved.")
    if not yes:
        ok = click.confirm("Continue?", default=False)
        if not ok:
            click.echo("Cancelled.")
            return
    # Clean the registry even if Windows still has an installed binary open.
    if os.name == "nt":
        for root in (install_root, *previous_path_root):
            _remove_windows_bin(root.expanduser().resolve() / "bin")
    # Remove installer-managed directories
    for dirname in _INSTALLER_DIRS:
        d = install_root / dirname
        if d.exists():
            shutil.rmtree(d)
            click.echo(f"  Removed {d}")
    # Purge everything if requested
    if purge and wd.exists():
        shutil.rmtree(wd)
        click.echo(f"  Removed {wd}")
    # Clean shell profiles
    for profile in _SHELL_PROFILES:
        if _remove_path_entry(profile):
            click.echo(f"  Cleaned {profile}")
    click.echo("")
    click.echo("QwenPaw uninstalled. Please restart your terminal.")
