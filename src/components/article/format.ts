export const capitalise = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

/** "2030-01" as "January 2030". */
export const month = (value: string): string =>
  new Date(`${value}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export const sourceLabels = { public: 'Public', private: 'Private', local: 'Local only' } as const;
