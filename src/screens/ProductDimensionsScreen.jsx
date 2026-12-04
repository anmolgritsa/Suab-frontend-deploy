/**
 * ProductDimensionsScreen.jsx — "Product Dimensions"
 *
 * Layout:
 *  - Navbar, Back pill and heading stay at the top.
 *  - Diagram card + dimension list scroll in the middle if needed.
 *  - "Confirm & Continue" button is pinned to the bottom.
 *
 * The pipe diagram is an inline SVG, so the three labels on it
 * (length / diameter / thickness) always show the real API values.
 *
 * i18n keys needed: back, confirmContinue, productDimensionsTitle,
 * productDimensionsSub, allotFinishedProduct, gradeLabel, lengthLabel,
 * diameterLabel, thicknessLabel.
 */

import BrandLogo from '../components/BrandLogo.jsx'
import LanguageDropdown from '../components/LanguageDropdown.jsx'
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  DiameterIcon,
  LengthIcon,
  ThicknessIcon,
} from '../components/icons.jsx'
import { useI18n } from '../i18n.jsx'

const normalize = (value) =>
  (value ?? '').toString().trim().toLowerCase()

/** Return the first non-empty value among the given keys. */
const pick = (obj, keys) =>
  keys.map((k) => obj?.[k]).find((v) => v != null && v !== '')

/** Dimension name, tolerant of different API field names. */
const nameOf = (d) =>
  pick(d, ['dimension_name', 'name', 'dimensionName', 'label'])

/** Split dimension into number and unit (tolerant of field names). */
function formatDimension(dimension) {
  const raw = pick(dimension, [
    'dimension_value',
    'value',
    'dimensionValue',
    'size',
  ])

  if (raw == null) {
    return { num: '—', unit: '' }
  }

  const n = Number(raw)

  return {
    num: Number.isFinite(n) ? String(n) : String(raw),
    unit: pick(dimension, ['unit', 'dimension_unit', 'uom']) ?? '',
  }
}

const DIMENSIONS = [
  { key: 'length', labelKey: 'lengthLabel', names: ['length'] },
  {
    key: 'diameter',
    labelKey: 'diameterLabel',
    names: ['diameter', 'outer diameter', 'outer_diameter', 'dia', 'od'],
  },
  {
    key: 'thickness',
    labelKey: 'thicknessLabel',
    names: ['thickness', 'wall thickness', 'wall_thickness', 'thk'],
  },
]

const DIMENSION_ICONS = {
  length: LengthIcon,
  diameter: DiameterIcon,
  thickness: ThicknessIcon,
}

/** Find dimension by exact name first, then partial match. */
function findDimension(dimensions, names) {
  for (const name of names) {
    const exact = dimensions.find((d) => normalize(nameOf(d)) === name)
    if (exact) return exact
  }

  for (const name of names) {
    // Skip very short names so 'od' / 'dia' don't match random words
    if (name.length < 4) continue

    const partial = dimensions.find((d) => {
      const candidate = normalize(nameOf(d))
      return (
        candidate !== '' &&
        (candidate.includes(name) || name.includes(candidate))
      )
    })

    if (partial) return partial
  }

  return null
}

const textOf = ({ num, unit }) => (unit ? `${num} ${unit}` : num)

/** A rounded label box on the diagram; grows with its text. */
function CalloutBox({ cx, cy, text, minW = 58, maxRight = 346 }) {
  const w = Math.max(minW, text.length * 8.4 + 22)
  const x = Math.min(cx - w / 2, maxRight - w)

  return (
    <g>
      <rect x={x} y={cy - 13} width={w} height={26} rx={8} className="pdim-box" />
      <text
        x={x + w / 2}
        y={cy}
        textAnchor="middle"
        dominantBaseline="central"
        className="pdim-box__text"
      >
        {text}
      </text>
    </g>
  )
}

/** Silver pipe with dimension arrows and value labels. */
function PipeDiagram({ length, diameter, thickness, summary }) {
  return (
    <svg
      className="pdim-svg"
      viewBox="0 0 350 192"
      role="img"
      aria-label={summary}
    >
      <defs>
        <linearGradient id="pdim-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f1f4f9" />
          <stop offset="0.3" stopColor="#cfd5e0" />
          <stop offset="0.62" stopColor="#a3acbd" />
          <stop offset="0.85" stopColor="#8993a8" />
          <stop offset="1" stopColor="#b4bccb" />
        </linearGradient>
      </defs>

      {/* Pipe body */}
      <ellipse cx="50" cy="100" rx="22" ry="43.5" fill="url(#pdim-body)" />
      <rect x="50" y="56.5" width="170" height="87" fill="url(#pdim-body)" />
      <rect x="50" y="64" width="170" height="6" rx="3" fill="#ffffff" opacity="0.35" />

      {/* Open end: wall ring + dark bore */}
      <ellipse cx="220" cy="100" rx="22" ry="43.5" fill="#e9edf4" stroke="#a9b2c4" strokeWidth="1.5" />
      <ellipse cx="220" cy="100" rx="13.5" ry="29" fill="#1e2a45" />
      <ellipse cx="220" cy="100" rx="13.5" ry="29" fill="none" stroke="#3c4a6b" strokeWidth="2" />

      {/* Diameter: vertical arrow + label */}
      <line x1="263" y1="60" x2="263" y2="140" className="pdim-line" />
      <polygon points="263,50 258,61 268,61" className="pdim-head" />
      <polygon points="263,150 258,139 268,139" className="pdim-head" />
      <CalloutBox cx={306} cy={100} text={textOf(diameter)} />

      {/* Length: horizontal arrow + label */}
      <line x1="31" y1="172" x2="219" y2="172" className="pdim-line" />
      <polygon points="22,172 33,167 33,177" className="pdim-head" />
      <polygon points="228,172 217,167 217,177" className="pdim-head" />
      <CalloutBox cx={125} cy={172} text={textOf(length)} minW={88} />

      {/* Thickness: leader line from the pipe wall + label */}
      <line x1="229" y1="135" x2="276" y2="159" className="pdim-line" />
      <circle cx="229" cy="135" r="3" className="pdim-dot" />
      <CalloutBox cx={292} cy={172} text={textOf(thickness)} />
    </svg>
  )
}

export default function ProductDimensionsScreen({
  assignment,
  onBack,
  onContinue,
}) {
  const { t } = useI18n()

  // Finished product from Assignments API (tolerant of response shape)
  const product =
    assignment?.finished_products?.[0] ??
    assignment?.finished_product ??
    assignment?.product ??
    null

  const dimensions = Array.isArray(product?.dimensions)
    ? product.dimensions
    : product?.product_dimensions ?? []

  // Resolve dimension readouts
  const readouts = DIMENSIONS.map(({ key, labelKey, names }) => ({
    key,
    label: t(labelKey),
    Icon: DIMENSION_ICONS[key],
    ...formatDimension(findDimension(dimensions, names)),
  }))

  const byKey = Object.fromEntries(readouts.map((r) => [r.key, r]))

  const summary = readouts
    .map((r) => `${r.label} ${textOf(r)}`)
    .join(', ')

  return (
    <div className="pdim-screen">
      <div className="pdim-fixed">
        <header className="pdim-nav">
          <BrandLogo height={26} />
          <LanguageDropdown />
        </header>

        <div className="pdim-backbar">
          <button type="button" className="pdim-back" onClick={onBack}>
            <ArrowLeftIcon size={16} />
            <span>{t('back')}</span>
          </button>
        </div>

        <div className="pdim-heading">
          <h1 className="pdim-heading__title">{t('productDimensionsTitle')}</h1>
          <p className="pdim-heading__sub">{t('productDimensionsSub')}</p>
        </div>
      </div>

      <main className="pdim-body">
        {/* Diagram */}
        <section
          className="pdim-card pdim-card--diagram"
          aria-label={t('allotFinishedProduct')}
        >
          <PipeDiagram
            length={byKey.length}
            diameter={byKey.diameter}
            thickness={byKey.thickness}
            summary={summary}
          />
        </section>

        {/* Dimension list */}
        <section
          className="pdim-card pdim-card--dims"
          aria-label={t('productDimensionsTitle')}
        >
          <div className="pdim-dims__head">
            <span className="pdim-dims__product">
              {product?.product_name ?? '—'}
            </span>

            {product?.grade ? (
              <span className="pdim-dims__grade">
                {t('gradeLabel')} {product.grade}
              </span>
            ) : null}
          </div>

          <dl className="pdim-dims__list">
            {readouts.map(({ key, label, Icon, num, unit }) => (
              <div key={key} className="pdim-dims__item">
                <span className="pdim-dims__icon" aria-hidden="true">
                  <Icon size={20} />
                </span>

                <dt className="pdim-dims__label">{label}</dt>

                <dd className="pdim-dims__value">
                  <span className="pdim-dims__num">{num}</span>
                  {unit ? (
                    <span className="pdim-dims__unit"> {unit}</span>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <footer className="pdim-footer">
        <button
          type="button"
          className="pdim-continue"
          onClick={onContinue ?? onBack}
        >
          <span>{t('confirmContinue')}</span>
          <ArrowRightIcon size={20} />
        </button>
      </footer>
    </div>
  )
}
