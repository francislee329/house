"""Start both the main API and floorplan-to-3d sidecar."""

import subprocess
import sys
import time
import os
import urllib.request

def wait_for_port(port, timeout=30):
    """Wait until a port is accepting connections."""
    start = time.time()
    while time.time() - start < timeout:
        try:
            urllib.request.urlopen(f"http://localhost:{port}/healthz", timeout=2)
            return True
        except Exception:
            time.sleep(1)
    return False

def main():
    project_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

    # Start floorplan-to-3d sidecar on port 8001
    print("[1/2] Starting floorplan-to-3d sidecar on port 8001...")
    sidecar = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "src.api.floorplan3d_integration:app",
         "--host", "0.0.0.0", "--port", "8001"],
        cwd=project_root,
    )

    if not wait_for_port(8001, timeout=30):
        print("ERROR: floorplan-to-3d sidecar failed to start on port 8001")
        sidecar.terminate()
        sys.exit(1)
    print("  ✓ sidecar ready on port 8001")

    # Start main API on port 8000
    print("[2/2] Starting main API on port 8000...")
    main_api = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "src.api.main:app",
         "--host", "0.0.0.0", "--port", "8000"],
        cwd=project_root,
    )

    if not wait_for_port(8000, timeout=15):
        print("ERROR: main API failed to start on port 8000")
        sidecar.terminate()
        main_api.terminate()
        sys.exit(1)
    print("  ✓ main API ready on port 8000")
    print("\nBoth services running. Press Ctrl+C to stop.")

    try:
        sidecar.wait()
        main_api.wait()
    except KeyboardInterrupt:
        print("\nShutting down...")
        sidecar.terminate()
        main_api.terminate()

if __name__ == "__main__":
    main()
