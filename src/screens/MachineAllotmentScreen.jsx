/**
 * MachineAllotmentScreen.jsx — "Machine Allotment".
 *
 * DEMO MODE (DEMO_MODE = true below): this screen makes no API call and
 * ignores the `assignment` prop that App.jsx fills from the Assignments API.
 * It shows DEMO_RESPONSE's first assignment instead, and "Start Work" uses a
 * demo stand-in for updateAssignmentStatus (the PATCH is commented out).
 * To go back to live data: set DEMO_MODE to false, restore the
 * updateAssignmentStatus import and swap the call in handleNext (both are
 * marked "LIVE API" below).
 *
 * Step 3 of the daily flow: after checking in, the worker sees today's
 * assignment — the machine number and the job it runs — and taps Start Work
 * to reach the homepage.
 *
 * The "Checked in at …" badge uses the optional `checkedInAt` prop (an ISO
 * string or Date from the attendance step). In demo mode, if it isn't passed,
 * the time the screen opened is shown instead.
 */

import { useRef, useState } from 'react'
import allotmentImageUrl from '../assets/allotment-machine.png'
import BrandLogo from '../components/BrandLogo.jsx'
import LanguageDropdown from '../components/LanguageDropdown.jsx'
import PrimaryButton from '../components/PrimaryButton.jsx'
import {
  ArrowLeftIcon,
  ChevronRightIcon,
  CogIcon,
  WrenchIcon,
} from '../components/icons.jsx'
import { useI18n } from '../i18n.jsx'
// LIVE API: import { updateAssignmentStatus } from '../utils/assignmentsApi.js'
import { saveAllotment, saveAssignedQuantity } from '../utils/storage.js'

/* Small local icons so this file doesn't depend on new exports in icons.jsx */
function CheckCircleIcon({ size = 18, ...props }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      {...props}
    >
      <circle cx="12" cy="12" r="11" fill="currentColor" />
      <path
        d="M7 12.5l3.2 3.2L17 8.8"
        stroke="#fff"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function ArrowRightIcon({ size = 20, ...props }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  )
}

/* ###section-demo### */
// Master switch: true = demo data and no API calls, false = live behaviour.
const DEMO_MODE = true

// Sample response of the Assignments API (GET .../assignments).
const DEMO_RESPONSE = {
  data: [
    {
      id: 'a8522eb2-0928-4a91-bafb-775fe6e32899',
      title: 'Stainless Steel Welded Pipes',
      description: 'Grade SS 304',
      machine_number: 'M-01',
      product_type: 'Stainless Steel Welded Pipes',
      quantity_target: 2000,
      rate_per_unit: null,
      due_date: '2026-12-01',
      status: 'in_progress',
      accepted_at: '2026-12-01T11:57:04.762+00:00',
      assignment_date: '2026-12-01T11:51:49.958815+00:00',
      supervisor: null,
      raw_materials: [
        {
          id: 'e0953364-4aed-4668-bea7-de4a6c6767d0',
          material_name: 'Steel Coil/Strip',
          grade: 'SS 304',
          specification: 'ASTM A240',
          quantity: 1200,
          quantity_unit: 'kg',
        },
      ],
      finished_products: [
        {
          id: 'f552603c-fec3-465b-aacf-09b11133dcaa',
          product_name: 'Stainless Steel Welded Pipes',
          grade: 'SS 304',
          quantity_target: 2000,
          quantity_unit: 'pcs',
          dimensions: [
            {
              id: '50f20f45-6bd5-45d1-b91c-302dbae40e7e',
              dimension_name: 'Length',
              dimension_value: 6,
              unit: 'meter',
            },
            {
              id: '48a672d8-74e9-4b44-9ad2-c769f88f0419',
              dimension_name: 'Diameter',
              dimension_value: 15,
              unit: 'mm',
            },
            {
              id: 'cb7da824-cfcd-4567-9492-c0f295f15349',
              dimension_name: 'Thickness',
              dimension_value: 4,
              unit: 'mm',
            },
          ],
        },
      ],
    },
  ],
}

// What the screen reads in demo mode, in the same { status, data } shape the
// shared Assignments state uses.
const DEMO_ASSIGNMENT = { status: 'ready', data: DEMO_RESPONSE.data[0] }

// Stand-in for updateAssignmentStatus(id, status): resolves after a short
// pause so the "starting" state still shows. No PATCH request is made.
function demoUpdateAssignmentStatus() {
  return new Promise((resolve) => {
    setTimeout(resolve, 400)
  })
}
/* ###endsection */

export default function MachineAllotmentScreen({
  assignment,
  checkedInAt,
  onRetryAssignment,
  onBack,
  onConfirm,
  onOpenScreen,
}) {
  // Translation and language
  const { lang, t } = useI18n()

  // Check-in time shown in the badge. Falls back to "now" (at first render)
  // in demo mode when the attendance step doesn't pass a time.
  const [openedAt] = useState(() => new Date())
  const checkInSource = checkedInAt ?? (DEMO_MODE ? openedAt : null)
  const checkInDate = checkInSource ? new Date(checkInSource) : null

  const checkedInLabel =
    checkInDate && !Number.isNaN(checkInDate.getTime())
      ? checkInDate.toLocaleTimeString(lang, {
          hour: 'numeric',
          minute: '2-digit',
        })
      : ''

  // Assignments state: the demo assignment in demo mode, otherwise the
  // shared Assignments API state owned by App.
  const { status, data } = DEMO_MODE
    ? DEMO_ASSIGNMENT
    : (assignment ?? {
        status: 'idle',
        data: null,
      })

  const [starting, setStarting] = useState(false)
  const [startFailed, setStartFailed] = useState(false)

  const inFlightRef = useRef(new Set())
  const startedRef = useRef(new Set())

  /**
   * Accept today's machine:
   * (demo) mark the assignment in_progress without any request,
   * save allotment locally and move to homepage.
   */
  async function handleNext() {
    const assignmentId = data?.work_assignment_id ?? data?.id

    // Prevent duplicate API calls
    if (
      !assignmentId ||
      startedRef.current.has(assignmentId) ||
      inFlightRef.current.has(assignmentId)
    ) {
      if (!assignmentId) setStartFailed(true)
      return
    }

    inFlightRef.current.add(assignmentId)
    setStarting(true)
    setStartFailed(false)

    try {
      // LIVE API: await updateAssignmentStatus(assignmentId, 'in_progress')
      await demoUpdateAssignmentStatus() // demo: no PATCH request

      startedRef.current.add(assignmentId)

      // Save machine allotment
      const stamped = saveAllotment({
        machineId: data.machine_number,
        machineName: data.machine_number,
        machineType: data.product_type,
        targetQuantity: data.quantity_target,
        acceptedAt: data.accepted_at ?? new Date().toISOString(),
      })

      // Save assigned quantity
      if (
        Number.isFinite(data.quantity_target) &&
        data.quantity_target > 0
      ) {
        saveAssignedQuantity(data.quantity_target)
      }

      onConfirm(stamped)
    } catch {
      // Allow retry if the request fails
      inFlightRef.current.delete(assignmentId)
      setStartFailed(true)
    } finally {
      setStarting(false)
    }
  }

  return (
    <div className="home allot">
      <header className="home__topbar">
        <BrandLogo />
        <LanguageDropdown />
      </header>

      {/* Back to attendance */}
      <button
        type="button"
        className="back-button home__back"
        aria-label={t('backToCheckIn')}
        onClick={onBack}
      >
        <ArrowLeftIcon size={18} aria-hidden="true" />
        <span>{t('backToCheckIn')}</span>
      </button>

      <div className="allot__main">
        {/* Check-in badge */}
        {checkedInLabel && (
          <p className="allot__checkin">
            <CheckCircleIcon size={20} aria-hidden="true" />
            <span>
              {t('allotCheckedInAt').replace('{time}', checkedInLabel)}
            </span>
          </p>
        )}

        <h1 className="screen__title">{t('allotTitle')}</h1>

        <p className="allot__sub">{t('allotConfirmSub')}</p>

        {/* Machine artwork */}
        <img
          className="allot__image"
          src={allotmentImageUrl}
          alt=""
          aria-hidden="true"
          draggable="false"
          loading="eager"
        />

        {/* Loading state */}
        {status === 'loading' && (
          <div className="allot__state" role="status">
            <span className="loc-spinner" aria-hidden="true" />
            <p className="allot__state-text">{t('allotLoading')}</p>
          </div>
        )}

        {/* Empty state */}
        {!data && status === 'empty' && (
          <div className="allot__state">
            <p className="allot__state-text">{t('allotEmptySub')}</p>
          </div>
        )}

        {/* Error / retry state */}
        {!data && status !== 'empty' && status !== 'loading' && (
          <div className="allot__state">
            <p className="allot__state-text">{t('allotErrorSub')}</p>

            <PrimaryButton onClick={onRetryAssignment}>
              {t('allotRetry')}
            </PrimaryButton>
          </div>
        )}

        {/* Assignment details */}
        {data && status !== 'loading' && (
          <>
            <div className="allot__cards">
              {/* Machine number */}
              <button
                type="button"
                className="allot-card allot-card--machine allot-card--tap"
                onClick={() => onOpenScreen('machine-inputs')}
              >
                <span className="allot-card__badge" aria-hidden="true">
                  <CogIcon size={34} />
                </span>

                <span className="allot-card__text">
                  <span className="allot-card__label">
                    {t('allotMachineNo')}
                  </span>

                  <strong className="allot-card__value">
                    {data.machine_number}
                  </strong>
                </span>

                <span className="allot-card__chevron" aria-hidden="true">
                  <ChevronRightIcon size={22} />
                </span>
              </button>

              {/* Job / output */}
              <button
                type="button"
                className="allot-card allot-card--job allot-card--tap"
                onClick={() => onOpenScreen('product-dimensions')}
              >
                <span className="allot-card__badge" aria-hidden="true">
                  <WrenchIcon size={34} />
                </span>

                <span className="allot-card__text">
                  <span className="allot-card__label">{t('allotJob')}</span>

                  <strong className="allot-card__value">
                    {data.product_type}
                  </strong>
                </span>

                <span className="allot-card__chevron" aria-hidden="true">
                  <ChevronRightIcon size={22} />
                </span>
              </button>
            </div>

            {/* Actions */}
            <div className="allot__actions">
              <PrimaryButton onClick={handleNext} disabled={starting}>
                {starting ? (
                  t('allotStarting')
                ) : (
                  <>
                    {t('allotStartWork')}
                    <ArrowRightIcon size={20} aria-hidden="true" />
                  </>
                )}
              </PrimaryButton>

              {/* Assignment status error */}
              {startFailed && (
                <p className="allot__api-error" role="alert">
                  {t('allotStatusError')}
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
