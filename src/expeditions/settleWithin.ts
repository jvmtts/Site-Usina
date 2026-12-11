/** Resolve quando a promessa termina (bem ou mal) ou quando o prazo acaba, o que vier antes. */
export function settleWithin(promise: Promise<unknown>, ms: number): Promise<void> {
  return new Promise(resolve => {
    const timer = setTimeout(resolve, ms)
    promise.then(() => undefined, () => undefined).finally(() => { clearTimeout(timer); resolve() })
  })
}
