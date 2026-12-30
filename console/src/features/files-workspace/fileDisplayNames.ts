interface FileName {
  id: string;
  name: string;
  path: string;
  root?: string;
}

/** Show only as much of the parent path as the user needs to tell files apart. */
export function distinguishFileNames(files: FileName[]): Map<string, string> {
  const labels = new Map<string, string>();
  const groups = new Map<string, FileName[]>();
  for (const file of files) {
    const key = file.name.toLocaleLowerCase();
    const group = groups.get(key) ?? [];
    group.push(file);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    if (group.length === 1) continue;
    const identities = group.map((file) =>
      JSON.stringify([file.root, file.path.replace(/\\/g, "/")]),
    );
    if (new Set(identities).size < 2) continue;
    const paths = group.map((file) =>
      file.path.replace(/\\/g, "/").split("/").filter(Boolean).slice(0, -1),
    );
    for (const [index, file] of group.entries()) {
      const directories = paths[index];
      const suffix = directories.findIndex((_, depth) => {
        const length = depth + 1;
        const tail = directories.slice(-length).join("/");
        return paths.every(
          (path, other) =>
            identities[other] === identities[index] ||
            path.slice(-length).join("/") !== tail,
        );
      });
      const prefix =
        suffix === -1
          ? [
              file.root?.replace(/^project:/, "").replace(/\\/g, "/"),
              ...directories,
            ]
              .filter(Boolean)
              .join("/")
          : directories.slice(-(suffix + 1)).join("/");
      if (prefix) labels.set(file.id, `${prefix}/`);
    }
  }
  return labels;
}
