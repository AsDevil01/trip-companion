// The drawing code for paper pictures, fetched once, the first time a screen needs it.
type Kit = typeof import('./stage') & typeof import('./scenes');
let kit: Promise<Kit> | null = null;
export const loadPaper = () =>
  (kit ??= Promise.all([import('./stage'), import('./scenes')])
    .then(([a, b]) => ({ ...a, ...b }))
    .catch((e) => {
      // A dropped connection: let the next screen try again.
      kit = null;
      throw e;
    }));
