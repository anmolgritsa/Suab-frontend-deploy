/**
 * MachineInputsScreen.jsx — "Machine Inputs"
 *
 * Layout:
 *  - Navbar, Back pill and heading stay at the top.
 *  - Material cards scroll in the middle if there are several.
 *  - Continue button is pinned to the bottom.
 *
 * i18n keys needed: back, machineInputsTitle, machineInputsSub, materialLabel,
 * gradeLabel, specificationLabel, noInputs, continue.
 *
 * Icons needed in ../components/icons.jsx: ArrowLeftIcon, ArrowRightIcon.
 * Image asset: put your coil image at ../assets/steel-coil.png
 * (or set m.image on a material to override per item).
 */

import BrandLogo from '../components/BrandLogo.jsx'
import LanguageDropdown from '../components/LanguageDropdown.jsx'
import { ArrowLeftIcon, ArrowRightIcon } from '../components/icons.jsx'
import { useI18n } from '../i18n.jsx'
import coilImage from '../../assets/steel-coil.png'
import '../styles/machine-inputs.css'

const pick = (obj, keys) =>
  keys.map((k) => obj?.[k]).find((v) => v != null && v !== '')

export default function MachineInputsScreen({ assignment, onBack, onContinue }) {
  const { t } = useI18n()

  const materials =
    assignment?.raw_materials ??
    assignment?.machine_inputs ??
    assignment?.inputs ??
    []

  return (
    <div className="mi-screen">
      <div className="mi-fixed">
        <header className="mi-nav">
          <BrandLogo height={26} />
          <LanguageDropdown />
        </header>

        <div className="mi-backbar">
          <button type="button" className="mi-back" onClick={onBack}>
            <ArrowLeftIcon size={16} />
            <span>{t('back')}</span>
          </button>
        </div>

        <div className="mi-heading">
          <h1 className="mi-heading__title">{t('machineInputsTitle')}</h1>
          <p className="mi-heading__sub">{t('machineInputsSub')}</p>
        </div>
      </div>

      <main className="mi-body">
        {materials.length === 0 ? (
          <p className="mi-empty">{t('noInputs')}</p>
        ) : (
          materials.map((m, i) => {
            const name = pick(m, ['material_name', 'name', 'product_name']) ?? '—'
            const grade = pick(m, ['grade']) ?? '—'
            const spec = pick(m, ['specification', 'spec']) ?? '—'

            return (
              <section className="mi-card" key={m.id ?? i}>
                <div className="mi-card__media">
                  <img src={m.image ?? coilImage} alt={name} />
                </div>

                <p className="mi-card__tag">
                  {t('materialLabel')} {i + 1}
                </p>
                <h2 className="mi-card__name">{name}</h2>

                <dl className="mi-card__rows">
                  <div className="mi-card__row">
                    <dt>{t('gradeLabel')}</dt>
                    <dd>
                      <span className="mi-pill mi-pill--grade">{grade}</span>
                    </dd>
                  </div>
                  <div className="mi-card__row">
                    <dt>{t('specificationLabel')}</dt>
                    <dd>
                      <span className="mi-pill mi-pill--spec">{spec}</span>
                    </dd>
                  </div>
                </dl>
              </section>
            )
          })
        )}
      </main>

      <footer className="mi-footer">
        <button type="button" className="mi-continue" onClick={onContinue ?? onBack}>
          <span>{t('continue')}</span>
          <ArrowRightIcon size={20} />
        </button>
      </footer>
    </div>
  )
}
