// The study page's address names what is open (req/shell/image/address): #<n> for the image numbered n in the study
// index, #<n>+model once its common model is loaded too. No id of the store is ever in it.
const ADDRESS = /^#(\d+)(\+model)?$/;

export const imageAddress = {
  // {n, model} for a hash that names an image by its number, else null
  /**
   * @param {string} hash
   * @returns {{ n: number, model: boolean } | null}
   */
  parse(hash) {
    const m = ADDRESS.exec(hash);
    return m ? { n: Number(m[1]), model: !!m[2] } : null;
  },
  // the hash naming image n, with its model; "" for an image with no number
  /** @param {{ n?: number | null, model?: boolean }} at */
  format({ n, model = false }) {
    return Number.isInteger(n) ? `#${n}${model ? "+model" : ""}` : "";
  },
};
