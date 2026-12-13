// A value as JSON writes it, apart from the contract so the workers, which have no DOM, can name it too.
export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
