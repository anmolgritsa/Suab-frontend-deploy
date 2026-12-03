/**
 * EnableLocationScreen.jsx — "Location Off" (map gate LOCATION_DISABLED).
 *
 * DEMO MODE: the map API call (runLocationCheck) is commented out below and
 * the location check uses DEMO_LOCATION_RESPONSE instead — no request is
 * made. To go back to the live check, delete the demo block, un-comment the
 * runLocationCheck import and swap the call in handleTurnOn (both are marked
 * "LIVE API" below).
 *
 * Reuses the attendance screen's location-off design (purple theme, the
 * shared AttendanceArt). "Turn On Location" opens the device's location
 * settings; when the worker comes back the map check runs again — with
 * coordinates once location is on, or { isLocationEnabled: false } again,
 * which keeps the worker right here (App.jsx routes the verdict).
 */

import { useState } from 'react'
import BrandLogo from '../components/BrandLogo.jsx'
import LanguageDropdown from '../components/LanguageDropdown.jsx'
import PrimaryButton from '../components/PrimaryButton.jsx'
import Toast from '../components/Toast.jsx'
import AttendanceArt from '../components/AttendanceArt.jsx'
import { useI18n } from '../i18n.jsx'
// LIVE API: import { MAP_STATUS, runLocationCheck } from '../utils/mapApi.js'
import { MAP_STATUS } from '../utils/mapApi.js'

/* ###section-demo### */
// Sample map-API verdict: the worker is inside the geofence.
const DEMO_LOCATION_RESPONSE = {
  status: 'INSIDE_GEOFENCE',
  message: 'Location verified successfully.',
}

// The API's status strings → the app's MAP_STATUS values (App.jsx routes on
// these: INSIDE → check-in, OUTSIDE → not-at-location, DISABLED → stay here).
const DEMO_STATUS_MAP = {
  INSIDE_GEOFENCE: MAP_STATUS.INSIDE,
  OUTSIDE_GEOFENCE: MAP_STATUS.OUTSIDE,
  LOCATION_DISABLED: MAP_STATUS.DISABLED,
}

// Stand-in for runLocationCheck(): resolves with the demo verdict after a
// short pause so the "checking" state still shows. No network request.
function runDemoLocationCheck() {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve(DEMO_STATUS_MAP[DEMO_LOCATION_RESPONSE.status])
    }, 600)
  })
}
/* ###endsection */

/* ###section-settings### */
/** Best-effort jump to the device location settings (Android intent —
    browsers that can't honour it simply ignore the navigation). */
function openLocationSettings() {
  try {
    if (/android/i.test(navigator.userAgent)) {
      window.open(
        'intent:#Intent;action=android.settings.LOCATION_SOURCE_SETTINGS;end',
        '_blank',
      )
    }
  } catch {
    /* settings not reachable — the re-check below still runs */
  }
}

/** Resolve once the worker is back from the settings app (focus/visibility).
    When nothing opened — e.g. on desktop — a short fallback pause keeps the
    re-check moving; when the page DID go hidden we wait for the return. */
function waitForReturn(fallbackMs = 2500) {
  return new Promise((resolve) => {
    let wentHidden = false
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      window.removeEventListener('focus', finish)
      document.removeEventListener('visibilitychange', onVisibility)
      clearTimeout(fallback)
      resolve()
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') wentHidden = true
      else finish()
    }
    const fallback = setTimeout(() => {
      if (!wentHidden) finish()
    }, fallbackMs)
    window.addEventListener('focus', finish)
    document.addEventListener('visibilitychange', onVisibility)
  })
}
/* ###endsection */

export default function EnableLocationScreen({ onResult }) {
  const { t } = useI18n()
  const [checking, setChecking] = useState(false)
  const [toast, setToast] = useState(null)

  /* ###section-handler### */
  /** "Turn On Location": open the device settings, then re-validate on
      return. Still disabled → stay here with a toast; otherwise App.jsx
      routes the verdict (INSIDE → check-in, OUTSIDE → not-at-location). */
  async function handleTurnOn() {
    if (checking) return
    setChecking(true)
    openLocationSettings()
    await waitForReturn()
    try {
      // LIVE API: const status = await runLocationCheck()
      const status = await runDemoLocationCheck() // demo: INSIDE_GEOFENCE
      if (status === MAP_STATUS.DISABLED) {
        setToast(t('locStillOff')) // still off → stay on this screen
      } else {
        onResult(status)
      }
    } catch {
      setToast(t('locCheckFailed'))
    } finally {
      setChecking(false)
    }
  }
  /* ###endsection */

  return (
    <div className="att att--location-off">
      <header className="home__topbar">
        <BrandLogo />
        <LanguageDropdown />
      </header>

      <div className="att__main">
        <div className="att__body">
          <AttendanceArt state="location-off" />
          <h1 className="att__title">{t('attLocOffTitle')}</h1>
          <p className="att__subtitle">{t('attLocOffSub')}</p>
        </div>
        <div className="att__actions">
          <PrimaryButton variant="purple" onClick={handleTurnOn} disabled={checking}>
            {checking ? t('locChecking') : t('attTurnOnLocation')}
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
