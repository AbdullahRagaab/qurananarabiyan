// The first frame the app draws is the same green and the same mark as the launch screen the
// system shows, so the hand-off from the system splash to the app has no seam and nothing
// white flashes in between. The markup matches the splash in index.html exactly.
export default function StartupSplash() {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#14532d',
        zIndex: 9999,
      }}
    >
      <img src="/icon-192-v3.png" alt="" style={{ width: '40vmin', height: '40vmin', display: 'block' }} />
    </div>
  );
}
