export const steps = [0, 0.5, 1, 1.25, 2, 2.5, 5]
export function stepFor(id:string) {
  try {
    const n = Number(localStorage.getItem('strong.step.'+id) ?? '2.5')
    if (steps.includes(n)) return n
  } catch { /* storage disabled */ }
  return 2.5
}
export function saveStep(id:string,n:number) {
  try { localStorage.setItem('strong.step.'+id,String(n)) } catch { /* session only */ }
}
