// Git does the path filtering before reporting untracked directories, so source
// files cannot be hidden by an ignored generated directory's parent entry.
export const statusPathspec = ['.', ':(exclude)dist-qa-standalone', ':(exclude).vite-qa'];
export function hasSourceChanges(porcelain) { return porcelain.length > 0; }
