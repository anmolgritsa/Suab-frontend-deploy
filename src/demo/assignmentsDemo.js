/**
 * assignmentsDemo.js — DEMO stand-in for the Assignments API
 * (utils/assignmentsApi.js → GET .../assignments).
 *
 * The app is in demo mode: no network request is made. This module holds the
 * sample response the live edge function returns, in the exact same shape, so
 * re-enabling the API is a two-line swap in App.jsx (both spots are marked
 * "LIVE API" there).
 *
 * The record is the same one MachineAllotmentScreen.jsx shows for today's
 * allotment — the Product Dimensions screen reads
 * finished_products[0].dimensions from it:
 *   Length 6 meter · Diameter 15 mm · Thickness 4 mm
 *   (Stainless Steel Welded Pipes, grade SS 304)
 */

// Sample response of the Assignments API (GET .../assignments).
export const DEMO_ASSIGNMENT_RESPONSE = {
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

/**
 * Stand-in for fetchAssignments(): resolves with the API's `data` array —
 * the same contract the live client keeps (an array, empty when there is no
 * assignment). A short pause mirrors the network so the allotment screen's
 * loading state still shows. No request is made.
 */
export function demoFetchAssignments() {
  return new Promise((resolve) => {
    setTimeout(() => resolve(DEMO_ASSIGNMENT_RESPONSE.data), 300)
  })
}
