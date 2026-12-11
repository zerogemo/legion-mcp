import { messages as shared } from "../kitchen-operations/messages.mjs";

export const messages = {
  en: {
    ...shared.en,
    procurementTitle:"Procurement Intelligence", procurementIntro:"Compare delivered offers for a purchase request and keep a portable decision receipt.",
    purchaseRequest:"Import request JSON", purchaseQuotes:"Import quote CSV", quoteTemplate:"Download quote CSV template",
    purchaseEditor:"Open the detailed Purchase Desk editor (English)", purchaseItem:"Requested item",
    noOffer:"No comparable offer", purchaseTotal:"Selected landed total"
  },
  fr: {
    ...shared.fr,
    procurementTitle:"Achats et comparaison de devis", procurementIntro:"Comparez les offres livrées pour une demande d’achat et conservez un reçu vérifiable.",
    purchaseRequest:"Importer une demande JSON", purchaseQuotes:"Importer les devis CSV", quoteTemplate:"Télécharger le modèle de devis CSV",
    purchaseEditor:"Ouvrir l’éditeur détaillé Purchase Desk (anglais)", purchaseItem:"Article demandé",
    noOffer:"Aucune offre comparable", purchaseTotal:"Total livré des offres retenues"
  },
  es: {
    ...shared.es,
    procurementTitle:"Inteligencia de compras", procurementIntro:"Compare las ofertas con entrega para una solicitud de compra y conserve un comprobante verificable.",
    purchaseRequest:"Importar solicitud JSON", purchaseQuotes:"Importar ofertas CSV", quoteTemplate:"Descargar plantilla de ofertas CSV",
    purchaseEditor:"Abrir el editor detallado Purchase Desk (inglés)", purchaseItem:"Artículo solicitado",
    noOffer:"Sin oferta comparable", purchaseTotal:"Total con entrega de las ofertas seleccionadas"
  }
};
