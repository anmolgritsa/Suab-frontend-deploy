/**
 * MachineInputsScreen.jsx — "Machine Inputs" (Option B)
 *
 * Layout:
 *  - Navbar + heading are fixed at the top and never scroll.
 *  - Material data sits in the centre of the remaining space.
 *  - No cards, no bold text, no buttons. Hierarchy comes from size and colour.
 *
 * i18n keys needed: machineInputsTitle, machineInputsSub, materialLabel,
 * gradeLabel, specificationLabel, noInputs, backToAllotment.
 */

import BrandLogo from '../components/BrandLogo.jsx'
import LanguageDropdown from '../components/LanguageDropdown.jsx'
import { ArrowLeftIcon } from '../components/icons.jsx'
import { useI18n } from '../i18n.jsx'
import '../styles/machine-inputs.css'

const pick = (obj, keys) =>
  keys.map((k) => obj?.[k]).find((v) => v != null && v !== '')

export default function MachineInputsScreen({ assignment, onBack }) {
  const { t } = useI18n()

  const materials =
    assignment?.raw_materials ??
    assignment?.machine_inputs ??
    assignment?.inputs ??
    []

  return (
    <div className="mi-screen">
      {/* Fixed top: navbar + heading */}
      <div className="mi-fixed">
        <header className="mi-nav">
          <BrandLogo height={26} />
          <LanguageDropdown />
        </header>

        {/* Back arrow sits just below the navbar */}
        <div className="mi-backbar">
          <button
            type="button"
            className="mi-back"
            aria-label={t('backToAllotment')}
            onClick={onBack}
          >
            <ArrowLeftIcon size={22} />
          </button>
        </div>

        <div className="mi-heading">
          <h1 className="mi-heading__title">{t('machineInputsTitle')}</h1>
          <p className="mi-heading__sub">{t('machineInputsSub')}</p>
        </div>
      </div>

      {/* Centred data */}
      <main className="mi-body">
        <div className="mi-mid">
          {materials.length === 0 ? (
            <p className="mi-empty">{t('noInputs')}</p>
          ) : (
            materials.map((m, i) => (
              <section className="mi-item" key={m.id ?? i}>
                <table className="mi-table">
                  <caption className="mi-item__tag">
                    {t('materialLabel')} {i + 1}
                  </caption>
                  <tbody>
                    <tr className="mi-row mi-row--name">
                      <td colSpan={2}>
                        {pick(m, ['material_name', 'name', 'product_name']) ?? '—'}
                      </td>
                    </tr>
                    <tr className="mi-row mi-row--grade">
                      <th scope="row"><span>{t('gradeLabel')}</span></th>
                      <td><span>{pick(m, ['grade']) ?? '—'}</span></td>
                    </tr>
                    <tr className="mi-row mi-row--spec">
                      <th scope="row"><span>{t('specificationLabel')}</span></th>
                      <td><span>{pick(m, ['specification', 'spec']) ?? '—'}</span></td>
                    </tr>
                  </tbody>
                </table>
              </section>
            ))
          )}
        </div>
      </main>
    </div>
  )
}
