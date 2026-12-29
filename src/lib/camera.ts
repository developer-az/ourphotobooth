export type CameraProblem = "denied" | "missing" | "busy" | "insecure" | "lost" | "unknown";

export const CAMERA_HELP: Record<CameraProblem, { title: string; body: string }> = {
  denied: {
    title: "The camera is blocked",
    body: "Allow the camera for this site in your browser's address bar or settings, then try again.",
  },
  missing: { title: "No camera found", body: "Plug in a webcam, or open this page on a phone, then try again." },
  busy: { title: "The camera is busy", body: "Another app or tab is using it. Close that one, then try again." },
  insecure: { title: "The camera needs a secure page", body: "Browsers only allow the camera over https. Open the https address of this site." },
  lost: { title: "The camera stopped", body: "It was unplugged, or another app took it over." },
  unknown: { title: "The camera did not start", body: "Something went wrong while opening it. Try again, or restart the browser." },
};

export function problemFrom(error: unknown): CameraProblem {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "missing";
  if (name === "NotReadableError" || name === "AbortError") return "busy";
  return "unknown";
}

export async function openCamera(deviceId: string | null) {
  const size = { width: { ideal: 1280 }, height: { ideal: 960 } };
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: deviceId ? { deviceId: { exact: deviceId }, ...size } : { facingMode: "user", ...size },
    });
  } catch (error) {
    // The chosen camera may have been unplugged; any camera beats none.
    if (deviceId && error instanceof DOMException && ["OverconstrainedError", "NotFoundError"].includes(error.name)) {
      return navigator.mediaDevices.getUserMedia({ audio: false, video: size });
    }
    throw error;
  }
}

export const stopCamera = (stream: MediaStream | null) => stream?.getTracks().forEach((track) => track.stop());

/** People expect a mirror from a camera that faces them. A rear camera shows the world the right way round. */
export function facesVisitor(stream: MediaStream) {
  const track = stream.getVideoTracks()[0];
  const facing = track?.getSettings().facingMode;
  if (facing) return facing === "user";
  return !/\b(back|rear|environment)\b|후면/i.test(track?.label ?? "");
}
