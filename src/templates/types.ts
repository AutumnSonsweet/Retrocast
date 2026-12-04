export interface Lines {
  body: string;
  closing: string;
}

export type Template<C> = (c: C) => Lines;
