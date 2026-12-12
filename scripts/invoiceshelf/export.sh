#!/usr/bin/env bash
# Export one InvoiceShelf company as the JSON files `import:invoiceshelf` reads.
# Usage: export.sh <ssh-host> <db-container> <company-id> <output-dir>
# Example: export.sh tripolicenter invoiceshelf-3vc6xh-database-1 1 ~/Downloads/tripolicenter-invoiceshelf-db/export
set -euo pipefail

host=$1 container=$2 company=$3 out=$4
mkdir -p "$out"

query() { # name, SQL returning one JSON object per row
  ssh -o BatchMode=yes "$host" "docker exec -i $container sh -c 'MYSQL_PWD=\"\$MYSQL_ROOT_PASSWORD\" mariadb -uroot \"\$MYSQL_DATABASE\" -N -B --raw'" <<<"$2" | jq -s . >"$out/$1.json"
  echo "$1: $(jq length "$out/$1.json")"
}

query customers "SELECT JSON_OBJECT('id',id,'name',name,'contact_name',contact_name,'phone',phone,'email',email) FROM customers WHERE company_id=$company ORDER BY id;"
query items "SELECT JSON_OBJECT('id',i.id,'name',i.name,'price',i.price,'unit',u.name) FROM items i LEFT JOIN units u ON u.id=i.unit_id WHERE i.company_id=$company ORDER BY i.id;"
query invoices "SELECT JSON_OBJECT('id',id,'number',invoice_number,'date',DATE_FORMAT(invoice_date,'%Y-%m-%d %H:%i:%s'),'due',DATE_FORMAT(due_date,'%Y-%m-%d'),'status',status,'sub_total',sub_total,'discount_val',IFNULL(discount_val,0),'tax',tax,'total',total,'due_amount',due_amount,'notes',notes,'customer_id',customer_id) FROM invoices WHERE company_id=$company ORDER BY id;"
query lines "SELECT JSON_OBJECT('invoice_id',invoice_id,'item_id',item_id,'name',name,'description',description,'quantity',CAST(quantity AS CHAR),'price',price,'total',total,'discount_val',discount_val,'unit',unit_name) FROM invoice_items WHERE company_id=$company ORDER BY id;"
query payments "SELECT JSON_OBJECT('id',p.id,'invoice_id',p.invoice_id,'amount',p.amount,'date',DATE_FORMAT(p.payment_date,'%Y-%m-%d'),'method',pm.name,'ref',p.payment_number,'notes',p.notes) FROM payments p LEFT JOIN payment_methods pm ON pm.id=p.payment_method_id WHERE p.company_id=$company ORDER BY p.id;"
query history "SELECT JSON_OBJECT('number',i.invoice_number,'created_at',DATE_FORMAT(i.created_at,'%Y-%m-%dT%H:%i:%sZ'),'creator_name',u.name) FROM invoices i LEFT JOIN users u ON u.id=i.creator_id WHERE i.company_id=$company ORDER BY i.id;"
