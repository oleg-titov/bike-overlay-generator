# -*- mode: python ; coding: utf-8 -*-
"""PyInstaller spec for Bike Overlay Generator (macOS .app / Windows .exe).

Usage (from project root):
    python3 -m pip install pyinstaller
    python3 -m PyInstaller --clean --noconfirm build/OverlayGenerator.spec
"""

import os
import sys

project_root = os.path.abspath(os.path.join(SPECPATH, ".."))
frontend_src = os.path.join(project_root, "frontend")
app_version = os.environ.get("APP_VERSION", "0.2.0").lstrip("v") or "0.2.0"

block_cipher = None

a = Analysis(
    [os.path.join(project_root, "app.py")],
    pathex=[project_root],
    binaries=[],
    datas=[
        (frontend_src, "frontend"),
    ],
    hiddenimports=[
        "backend",
        "backend.config",
        "backend.ffmpeg_manager",
        "backend.converter",
        "backend.server",
        "backend.api",
    ],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=["tkinter"],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)

pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="OverlayGenerator",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=False,  # window / no-console mode
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)

coll = COLLECT(
    exe,
    a.binaries,
    a.zipfiles,
    a.datas,
    strip=False,
    upx=False,
    upx_exclude=[],
    name="OverlayGenerator",
)

if sys.platform == "darwin":
    app = BUNDLE(
        coll,
        name="OverlayGenerator.app",
        icon=None,
        bundle_identifier="com.overlaygenerator.app",
        info_plist={
            "CFBundleDisplayName": "Bike Overlay Generator",
            "CFBundleShortVersionString": app_version,
            "NSHighResolutionCapable": True,
        },
    )
