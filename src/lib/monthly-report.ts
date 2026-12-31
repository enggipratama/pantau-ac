/** Both monthly exports consume the same ordered tables; no second calculation
 * or hidden difference in filters/rows. All HTML is escaped. */
export type MonthlyReportTable={name:string;headers:string[];rows:(string|number|null)[][]};
const escapeHtml=(v:unknown)=>String(v??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]??c));
export function renderReportHtml(tables:readonly MonthlyReportTable[]){
  const body=tables.map(t=>"<h2>"+escapeHtml(t.name)+"</h2><table><thead><tr>"+t.headers.map(h=>"<th>"+escapeHtml(h)+"</th>").join("")+"</tr></thead><tbody>"+t.rows.map(r=>"<tr>"+r.map(v=>"<td>"+escapeHtml(v)+"</td>").join("")+"</tr>").join("")+"</tbody></table>").join("");
  return '<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Laporan MEKTEK</title><style>@page{size:A4 landscape;margin:10mm}body{font:10px Arial;color:#222}h1{font-size:20px}h2{font-size:14px;margin-top:20px;break-after:avoid}table{width:100%;table-layout:auto;border-collapse:collapse}td,th{border:1px solid #bbb;padding:4px;text-align:left;overflow-wrap:anywhere}th{background:whitesmoke}thead{display:table-header-group}tr{break-inside:avoid}</style></head><body><h1>MEKTEK | Laporan Bulanan</h1>'+body+'</body></html>';
}
