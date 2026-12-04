// Temporary packing-sheet lookup. Switch off to hide the filter and bag labels.
export const packingEnabled = true;

// In each entry, the packing-sheet name precedes any verified catalogue IDs.
// Entries with no IDs are visible in the selected bag for checking against the sheet.
const packingSheets = [
  [ // Bag 01
    ['Shoe rack', '034'],
    ['Round folding stool', '147'],
    ['Air cooler fan', '006'],
    ['Round storage box', '072'],
    ['Large vacuum cleaner', '083'],
    ['Popcorn machine', '068']
  ],
  [ // Bag 02
    ['Vacuum sealer', '048'],
    ['5-in-1 hot air styler', '022'],
    ['Bluetooth weight scale', '021'],
    ['Fuxiong cooking pot', '182'],
    ['Cooking pot with handle', '183'],
    ['Travel kettle', '024'],
    ['500 ml oil dispenser bottle', '168'],
    ['Derma Suction', '138'],
    ['Laundry bag', '091']
  ],
  [ // Bag 03
    ['Drain basket', '086'],
    ['Storage box (3 & 2)'],
    ['Storage box (06)'],
    ['3-piece storage box', '074'],
    ['Cutlery set'],
    ['Frying pan', '035'],
    ['Moving sand art', '026'],
    ['Solar light', '159'],
    ['Small vacuum cleaner', '029'],
    ['Facial roller', '046'],
    ['Large grip tape', '004'],
    ['Milk frother', '165'],
    ['Washing machine shock pads', '057'],
    ['Waterproofing tape', '015'],
    ['Shoe wet wipes', '143'],
    ['Kids’ file organizer', '023'],
    ['5-piece kitchen cloth set', '069']
  ],
  [ // Bag 04
    ['Travel bag set', '005'],
    ['Wash bag', '052'],
    ['Makeup bag', '073'],
    ['Hair towel', '027'],
    ['Pull reducer', '007'],
    ['Travel soap box', '003']
  ],
  [ // Bag 05
    ['Violent Fan air blower', '008'],
    ['14-egg boiler', '151'],
    ['Breast pump', '097'],
    ['Kids’ nail trimmer', '139']
  ],
  [ // Bag 06
    ['Shoe covers', '061'],
    ['3 L stainless steel food processor', '056'],
    ['Oven covers', '075'],
    ['7-egg boiler', '184'],
    ['Spa gel socks', '100'],
    ['Ice cleanser', '099'],
    ['Broom holder', '179']
  ],
  [ // Bag 07
    ['LED torch', '016'],
    ['Clothes drying rope', '124'],
    ['3 L stainless steel food processor', '056'],
    ['Plastic food processor'],
    ['Air fryer papers', '170'],
    ['Travel soap box', '003'],
    ['Food cover wrap'],
    ['Adjustable belt', '169'],
    ['Bath brush', '084'],
    ['Vegetable cutter and peeler', '171']
  ],
  [ // Bag 08
    ['Deep fryer', '155'],
    ['Power socket', '135'],
    ['12-piece silicone spoon set', '013'],
    ['Soap pump', '012'],
    ['5-piece silicone spoon set', '096']
  ],
  [ // Bag 09
    ['5-piece container set', '098'],
    ['3-piece rectangular container set', '074'],
    ['3-piece round container set'],
    ['Stainless steel lunch box (Rs. 1,750)', '017'],
    ['Mermaid lunch box', '033'],
    ['Heart lunch box', '174'],
    ['2-layer lunch box', '036']
  ],
  [ // Bag 10
    ['Pressure washer', '020'],
    ['Cloth storage bag', '085'],
    ['Spin cutter', '055'],
    ['Shoe foam cleaner', '142'],
    ['Yellow duck cup', '053']
  ],
  [ // Bag 11
    ['Electric kettle', '076'],
    ['Large vacuum cleaner', '083'],
    ['Juice blender', '080'],
    ['Herb saver', '180'],
    ['Table lamp', '167'],
    ['Oil comb', '001'],
    ['Bluetooth sunglasses', '028'],
    ['Mesh nebulizer', '031'],
    ['14-piece compressed towel set', '173'],
    ['Blood glucose monitor', '102']
  ],
  [ // Bag 12
    ['Lithium fan', '101'],
    ['Egg basket', '081'],
    ['Arctic Air cooler', '064'],
    ['Tablet holders', '134'],
    ['Scalp massager', '065'],
    ['5-piece blue stainless steel container set'],
    ['Stainless steel lunch box (Rs. 790)', '172'],
    ['Kitchen scale', '103'],
    ['Silicone scrubber', '059']
  ],
  [ // Bag 13
    ['Rice basket', '175'],
    ['Round and square masala box', '161'],
    ['Rectangular masala box', '104'],
    ['Hot Wheels', '156'],
    ['Fish scale remover', '094'],
    ['Fan duster', '140'],
    ['Cookware cleaner', '070'],
    ['Lunch bag', '154'],
    ['100 ml oil bottle', '141']
  ],
  [ // Bag 14
    ['3-layer stainless steel lunch box', '009'],
    ['Mini iron', '010'],
    ['8-compartment storage box', '058'],
    ['Kitchen press', '044']
  ],
  [ // Bag 15
    ['Flour strainer', '185'],
    ['Tennis trainer', '025'],
    ['Toothpaste case', '045'],
    ['3-piece wall hook set'],
    ['12-piece wall hook set'],
    ['12-piece coloured pencils', '088'],
    ['Play mat', '149'],
    ['Stationery set', '145'],
    ['5-in-1 stationery set', '092'],
    ['Fruit erasers', '109'],
    ['30-piece eraser pack', '121'],
    ['3-in-1 puzzle set', '110'],
    ['3D puzzle set'],
    ['Kids’ lunch box and bottle set'],
    ['Cake toppers', '066']
  ],
  [ // Bag 16
    ['Dinosaur bottles', '107'],
    ['Glass bottles', '127'],
    ['1 L transparent bottle', '108'],
    ['Sports water bottle', '181'],
    ['Thermos flask'],
    ['No. 05 stainless steel container', '152'],
    ['3-in-1 water bottle', '037'],
    ['Plates'],
    ['Shower cap', '042'],
    ['Heat bag', '137']
  ],
  [ // Bag 17
    ['8-inch butcher knife', '157'],
    ['16-inch butcher knife', '153'],
    ['Steel butcher knife'],
    ['Steel and wooden butcher knife', '095'],
    ['8-inch knife'],
    ['Fruit knife', '130'],
    ['Tablespoon pack'],
    ['Teaspoon set'],
    ['Folding stool', '038'],
    ['Transparent container set'],
    ['Toothbrush holders'],
    ['220 ml oil bottles', '146'],
    ['Foam cleaner', '112'],
    ['Air freshener'],
    ['Sticker remover spray'],
    ['Nima grinders'],
    ['Small 4-piece container set', '118'],
    ['Small 10-piece container set', '090'],
    ['Knife sharpener', '131']
  ],
  [ // Bag 18
    ['Toy hammer', '148'],
    ['2-in-1 dish washer', '078'],
    ['Silicone scraper', '105'],
    ['Coloured silicone spatula', '111'],
    ['Pink and green silicone spatula', '106'],
    ['Silicone spoon and spatula', '039'],
    ['Phone holders', '114'],
    ['Silicone whisks'],
    ['Scissors', '123'],
    ['Black comb', '119'],
    ['Coloured comb', '119'],
    ['Measuring cup set', '002'],
    ['Plastic bowl', '128'],
    ['White kids’ shoes', '120'],
    ['Silver kids’ shoes', '120'],
    ['4-piece stainless steel lunch box set', '177'],
    ['Chess board'],
    ['Large writing board', '129'],
    ['Small writing board', '129'],
    ['Slime box', '117'],
    ['Adult raincoat', '113'],
    ['Kids’ raincoat', '133']
  ],
  [ // Bag 19
    ['Door guard'],
    ['Corner rack set'],
    ['White rack set', '132'],
    ['4-layer egg storage', '087'],
    ['Tester and screwdriver', '089', '163'],
    ['Fly trap']
  ],
  [ // Bag 20
    ['Drain cleaner', '014'],
    ['Stain remover', '054'],
    ['Toilet gel', '011'],
    ['30-piece cleaning set', '176'],
    ['Laundry beads', '150']
  ],
  [ // Bag 21
    ['Laptop bag', '136'],
    ['Kids’ umbrella (Rs. 850)', '077'],
    ['Kids’ Stitch umbrella'],
    ['Kids’ cartoon umbrella', '077'],
    ['Ruby cups', '162'],
    ['Pen holders', '160'],
    ['Spoon holders', '079'],
    ['2-layer stainless steel lunch box'],
    ['3-in-1 water bottles', '037']
  ],
  [ // Bag 22
    ['Lighters'],
    ['Hair clips', '040'],
    ['Lice comb', '063']
  ],
  [ // Bag 23
    ['Toilet blocks', '019']
  ],
  [ // Bag 24
    ['Writing boards', '043'],
    ['Aloe gel', '071']
  ]
];

export const bagName = number => 'Bag ' + number;
export const packingBags = new Map();
export const productBags = new Map();

if (packingEnabled) {
  packingSheets.forEach((entries, index) => {
    const number = String(index + 1).padStart(2, '0');
    packingBags.set(number, entries.filter(([, id]) => !id).map(([name]) => name));
    for (const [, ...ids] of entries) {
      for (const id of ids) {
        if (!productBags.has(id)) productBags.set(id, new Set());
        productBags.get(id).add(number);
      }
    }
  });
}

export function productBagLabel(id) {
  const bags = productBags.get(id);
  return bags ? (bags.size === 1 ? 'Bag ' : 'Bags ') + [...bags].join(', ') : '';
}
