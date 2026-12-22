// Example dates count local calendar days relative to today.
export const limits = {items: 1000, backupBytes: 24_000_000, photoBytes: 8_000_000, previewWidth: 1500, soon: 7};
export const samples = [
  {name:'Trail shoes', store:'Alder Sporting Goods', status:'send', purchased:-19, price:'129.95', returns:2, notes:'Label printed. Keep the drop-off receipt until the refund appears.'},
  {name:'Desk lamp', store:'Harbour Home', status:'waiting', purchased:-24, price:'89.50', refund:'74.50', promised:-1, notes:'Seller confirmed a $74.50 refund after shipping. Check the statement.'},
  {name:'Wireless headphones', store:'Northline Audio', status:'kept', purchased:-333, price:'159.99', warranty:32, notes:'Save the serial number and store receipt together.'},
  {name:'Linen shirt', store:'Willow & Pine', status:'received', purchased:-34, price:'48.00', refund:'48.00', notes:'Credit appeared on the statement.'}
];

// Fictional prices. Date offsets use the visitor's local date.
export const priceSample = {
  name:'Countertop mixer', purchased:-12, seen:0, store:'Harbour Kitchen', offerStore:'Harbour Kitchen',
  sku:'MIX-290B', offerSku:'MIX-290B', channel:'online', offerChannel:'online',
  price:'229.99', currentPrice:'179.99', review:1, cutoff:6, returns:18, warranty:353,
  basis:'yes', policyRead:'yes', evidence:'Flyer, page 4 • blue mixer, 4 L',
  terms:'Fictional policy. Bring the original receipt and the flyer while the offer is active.',
  status:'decide', sheet:'yes'
};
