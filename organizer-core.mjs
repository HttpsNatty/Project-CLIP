export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const STORAGE_KEY = "project-clip-organizer";

const EMAIL_HEADER_PATTERN = /e[\s_-]?mail|correio|correo/i;

export function parseTable(name, matrix, id = `${Date.now()}-${Math.random()}`) {
  const nonEmptyRows = matrix.filter((row) =>
    Array.isArray(row) && row.some((value) => String(value ?? "").trim() !== ""),
  );
  const sourceHeaders = nonEmptyRows.shift() ?? [];
  const width = Math.max(sourceHeaders.length, ...nonEmptyRows.map((row) => row.length), 0);
  const headers = Array.from({ length: width }, (_, index) =>
    String(sourceHeaders[index] ?? "").trim() || `Coluna ${index + 1}`,
  );
  const emailColumn = headers.findIndex((header) => EMAIL_HEADER_PATTERN.test(header));
  const detectedEmailColumn = emailColumn >= 0
    ? emailColumn
    : headers.findIndex((_, column) =>
      nonEmptyRows.some((row) => EMAIL_PATTERN.test(String(row[column] ?? "").trim())),
    );

  return {
    id,
    name,
    headers,
    emailColumn: detectedEmailColumn,
    rows: nonEmptyRows.map((row, index) => {
      const values = Array.from({ length: width }, (_, column) =>
        String(row[column] ?? "").trim(),
      );
      return {
        id: index,
        values,
        email: detectedEmailColumn >= 0 ? values[detectedEmailColumn] : "",
        category: "",
        selected: false,
      };
    }),
  };
}

export function visibleRows(dataset, category = "all") {
  return dataset.rows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) =>
      category === "all" ||
      (category === "uncategorized" ? !row.category : row.category === category),
    );
}

export function selectedEmails(dataset) {
  return dataset.rows
    .filter((row) => row.selected && EMAIL_PATTERN.test(row.email))
    .map((row) => row.email);
}

export function assignCategory(dataset, category) {
  let assigned = 0;
  for (const row of dataset.rows) {
    if (row.selected) {
      row.category = category;
      assigned += 1;
    }
  }
  return assigned;
}
