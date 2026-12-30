type Device = Pick<Navigator, 'userAgent' | 'maxTouchPoints'>;

// iPadOS identifies itself as a Mac, but no Mac has a touch screen.
export function isAppleMobile(device: Device = navigator) {
  return /iPhone|iPad|iPod/.test(device.userAgent) ||
    (/Macintosh/.test(device.userAgent) && device.maxTouchPoints > 1);
}

export function isInstalledApp() {
  return matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
