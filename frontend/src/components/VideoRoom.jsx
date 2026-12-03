import { useEffect, useRef, useState } from 'react';

// In-site video: Jitsi Meet embedded inside the class page, no redirect.
export default function VideoRoom({ session, displayName, domain = 'meet.jit.si', onClose }) {
  const holder = useRef(null);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const room = session.room || `quran-academy-${session._id}`;
  const publicUrl = `https://${domain}/${room}`;

  useEffect(() => {
    let disposed = false;
    let instance = null;
    function boot() {
      if (disposed || !holder.current) return;
      try {
        instance = new window.JitsiMeetExternalAPI(domain, {
          roomName: room,
          parentNode: holder.current,
          width: '100%',
          height: '100%',
          userInfo: { displayName: displayName || 'مستخدم' },
          configOverwrite: {
            prejoinConfig: { enabled: true },
            disableDeepLinking: true,
            startWithAudioMuted: false,
            startWithVideoMuted: false,
            hideConferenceSubject: false,
          },
          interfaceConfigOverwrite: {
            SHOW_JITSI_WATERMARK: false,
            MOBILE_APP_PROMO: false,
          },
        });
        instance.addEventListener('videoConferenceLeft', () => onClose && onClose());
        setReady(true);
      } catch (e) {
        setError('مش قادر أشغّل الفيديو جوه الصفحة.');
      }
    }
    if (window.JitsiMeetExternalAPI) {
      boot();
    } else {
      const existing = document.querySelector('script[data-jitsi="1"]');
      if (existing) {
        existing.addEventListener('load', boot);
      } else {
        const s = document.createElement('script');
        s.src = `https://${domain}/external_api.js`;
        s.async = true;
        s.dataset.jitsi = '1';
        s.onload = boot;
        s.onerror = () => setError('مش قادر أحمّل الفيديو، جرّب تفتحه في تاب جديد.');
        document.head.appendChild(s);
      }
    }
    return () => {
      disposed = true;
      try {
        instance && instance.dispose();
      } catch {}
    };
  }, [domain, room, displayName]);

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose && onClose()}>
      <div className="modal video-modal">
        <div className="modal-head">
          <div>
            <strong>{session.title}</strong>
            <span className="muted"> - {session.date} {session.time}</span>
          </div>
          <div className="btn-row">
            <a className="btn small" href={publicUrl} target="_blank" rel="noreferrer">فتح في تاب جديد</a>
            <button className="btn small danger" onClick={onClose}>إغلاق</button>
          </div>
        </div>
        {error && <div className="error">{error}</div>}
        <div className="video-holder" ref={holder}>
          {!ready && !error && <p className="muted">جاري تحميل الحصة...</p>}
        </div>
        <p className="muted small-note">
          لو الكاميرا أو الميكروفون مش شغالين، اسمح للموقع بالوصول ليهم من إعدادات المتصفح، أو افتح الحصة في تاب جديد.
        </p>
      </div>
    </div>
  );
}
