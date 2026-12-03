/**
 * NotAtLocationScreen.jsx — "Not at Location" (map gate OUTSIDE_GEOFENCE).
 *
 * Reuses the attendance screen's not-at-location design (coral theme, the
 * shared AttendanceArt). "Try Again" re-runs the location validation: an
 * OUTSIDE_GEOFENCE verdict keeps the worker here, INSIDE_GEOFENCE continues
 * to the check-in page and LOCATION_DISABLED opens the enable-location
 * screen (all routed by App.jsx via onResult).
 *
 * DEMO MODE: the map API call (runLocationCheck) is commented out below and
 * replaced by a local demo verdict — "Try Again" always answers
 * INSIDE_GEOFENCE after a short pause, so the flow continues to the
 * check-in page. No network request is made. To restore live validation,
 * swap the marked "LIVE API" lines back (the original code is preserved as
 * comments).
 */

import { useState } from 'react'
import BrandLogo from '../components/BrandLogo.jsx'
import LanguageDropdown from '../components/LanguageDropdown.jsx'
import PrimaryButton from '../components/PrimaryButton.jsx'
import Toast from '../components/Toast.jsx'
import AttendanceArt from '../components/AttendanceArt.jsx'
import { useI18n } from '../i18n.jsx'
// LIVE API: import { MAP_STATUS, runLocationCheck } from '../utils/mapApi.js'
// DEMO MODE — the demo verdict constants (the same values the map API
// sends; only INSIDE is reachable in demo mode).
const MAP_STATUS = { INSIDE: 'INSIDE_GEOFENCE', OUTSIDE: 'OUTSIDE_GEOFENCE' }

export default function NotAtLocationScreen({ onResult }) {
  const { t } = useI18n()
  const [checking, setChecking] = useState(false)
  const [toast, setToast] = useState(null)

  /** Re-run the location validation (the coral button). */
  async function handleRetry() {
    if (checking) return
    setChecking(true)
    try {
      // LIVE API: const status = await runLocationCheck()
      // DEMO MODE — local stand-in for runLocationCheck(): always answers
      // INSIDE_GEOFENCE after a short pause so the "checking" state still
      // shows. No network request is made. To restore live validation,
      // comment this block and uncomment the LIVE API line above.
      await new Promise((resolve) => setTimeout(resolve, 400))
      const status = MAP_STATUS.INSIDE
      if (status === MAP_STATUS.OUTSIDE) {
        setToast(t('locStillOutside')) // still outside → stay on this screen
      } else {
        onResult(status) // INSIDE → check-in, DISABLED → enable-location
      }
    } catch {
      setToast(t('locCheckFailed'))
    } finally {
      setChecking(false)
    }
  }

  return (
    <div className="att att--not-at-location">
      <header className="home__topbar">
        <BrandLogo />
        <LanguageDropdown />
      </header>

      <div className="att__main">
        <div className="att__body">
          <AttendanceArt state="not-at-location" />
          <h1 className="att__title">{t('attNotAtTitle')}</h1>
          <p className="att__subtitle">{t('attNotAtSub')}</p>
        </div>
        <div className="att__actions">
          <PrimaryButton variant="coral" onClick={handleRetry} disabled={checking}>
            {checking ? t('locChecking') : t('screenRetry')}
          </PrimaryButton>
        </div>
      </div>

      <footer className="att__footer">
        <svg
          className="att__wave"
          viewBox="0 0 390 84"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M0 46C70 84 150 10 240 22c60 8 110-4 150 8v54H0z"
            fill="var(--att-tint)"
          />
        </svg>
      </footer>

      <Toast message={toast} onClose={() => setToast(null)} />
    </div>
  )
}
