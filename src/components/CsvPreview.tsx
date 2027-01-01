export function download(file: Blob, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),5000);
}

export function Preview({rows,label}: {rows:string[][]; label:string}) {
  return <div className="scroll-table" role="region" tabIndex={0} aria-label={label}>
    <table><thead><tr>{rows[0].map((h,i)=><th key={i}>{h}</th>)}</tr></thead>
      <tbody>{rows.slice(1).map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody>
    </table>
  </div>;
}
