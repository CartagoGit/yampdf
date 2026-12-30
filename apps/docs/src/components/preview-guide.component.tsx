/** @jsx h */
import { h } from 'preact';
import { SiteLayout } from './site-layout.component';
import type { Locale } from '../i18n/site.constant';
import { AppPanel } from '../../../../libs/app-shell/app-panel.component.tsx';
import { AppActionLink } from '../../../../libs/app-shell/app-action.component.tsx';
import { DOCS_PAGES, docsHref, localPreviewHref } from '../../../../libs/app-shell/navigation.service.ts';
import registry from '../../../preview/templates/data-variants.registry.json';

const invoice = registry.variants.find(item => item.id === 'invoice-research')!;
const instructions = {
  en: ['Preview guide', 'Make two invoices from one template', 'Open the invoice', 'Data', 'In local Preview, choose the invoice template and select Repeat as the operation, then open Data and choose the Autumn trail map preset.', 'Paste these two rows into Data (JSON). Change the second purchaseOrder to PO-7000. Leave the preset projection in place. Each row supplies a project name, invoice number and purchase order.', 'Code', 'The projection reads one item at a time and fills the matching fields in the invoice HTML. In the HTML tab, search for data-print-field to find the fields it updates.', 'Open Summary, select an export language and choose Inline to inspect the generated source. Choose Separate files to see the individual project files. Use the copy control on the source you need.'],
  es: ['Guía de Preview', 'Crea dos facturas con una plantilla', 'Abrir la factura', 'Datos', 'En Preview local, elige la plantilla de factura y selecciona la operación Repetir, abre Datos y elige el preajuste Autumn trail map.', 'Pega estas dos filas en Datos (JSON). Cambia el segundo purchaseOrder a PO-7000 y conserva la proyección del preajuste. Cada fila aporta un proyecto, un número de factura y un pedido de compra.', 'Código', 'La proyección lee cada fila y rellena los campos correspondientes en el HTML de la factura. En la pestaña HTML, busca data-print-field para encontrar esos campos.', 'Abre Resumen, selecciona el lenguaje de exportación y elige el modo en línea para ver el código generado. Selecciona archivos separados para ver los ficheros del proyecto. Usa el botón de copia del código que necesites.'],
  fr: ['Guide de Preview', 'Créer deux factures avec un modèle', 'Ouvrir la facture', 'Données', 'Dans Preview local, choisissez le modèle de facture et sélectionnez l’opération Répéter, ouvrez Données et choisissez le préréglage Autumn trail map.', 'Collez ces deux lignes dans Données (JSON). Remplacez le deuxième purchaseOrder par PO-7000 et conservez la projection du préréglage. Chaque ligne fournit un projet, un numéro de facture et un bon de commande.', 'Code', 'La projection lit chaque ligne et remplit les champs correspondants dans le HTML de la facture. Dans l’onglet HTML, recherchez data-print-field pour les retrouver.', 'Ouvrez le résumé, choisissez le langage d’export et le mode en ligne pour lire le code généré. Choisissez les fichiers séparés pour voir les fichiers du projet. Utilisez le bouton de copie du code voulu.'],
  pt: ['Guia do Preview', 'Crie duas faturas com um modelo', 'Abrir a fatura', 'Dados', 'No Preview local, escolha o modelo de fatura e selecione a operação Repetir, abra Dados e escolha a predefinição Autumn trail map.', 'Cole estas duas linhas em Dados (JSON). Altere o segundo purchaseOrder para PO-7000 e mantenha a projeção da predefinição. Cada linha fornece um projeto, um número de fatura e uma ordem de compra.', 'Código', 'A projeção lê uma linha de cada vez e preenche os campos correspondentes no HTML da fatura. No separador HTML, procure data-print-field para encontrar esses campos.', 'Abra o resumo, selecione a linguagem de exportação e escolha o modo em linha para ver o código gerado. Escolha ficheiros separados para ver os ficheiros do projeto. Use o botão de cópia do código pretendido.'],
} as const;

export function PreviewGuide({ locale, base, routePath }: { locale: Locale; base: string; routePath: string }) {
  const [title, heading, open, data, select, edit, code, projection, exportCode] = instructions[locale];
  const local = { en: 'Open running local Preview', es: 'Abrir Preview local en ejecución', fr: 'Ouvrir Preview local en cours d’exécution', pt: 'Abrir o Preview local em execução' };
  return <SiteLayout locale={locale} base={base} routePath={routePath} title={title}>
    <header class="page-heading"><h1>{heading}</h1>
      <AppActionLink href={docsHref(base, locale, DOCS_PAGES.preview) + '?template=invoice'}>{open}</AppActionLink>
    </header>
    <AppPanel id="data" aria-labelledby="guide-data"><h2 id="guide-data">{data}</h2><AppActionLink href={localPreviewHref('')}>{local[locale]}</AppActionLink><ol><li>{select}</li><li>{edit}</li></ol>
      <div data-code-language="json" data-code-label={invoice.name[locale]}><pre><code>{JSON.stringify(invoice.data, null, 2)}</code></pre></div>
    </AppPanel>
    <AppPanel id="code" aria-labelledby="guide-code"><h2 id="guide-code">{code}</h2><p>{projection}</p>
      <div data-code-language="javascript" data-code-label={code}><pre><code>{registry.projection}</code></pre></div>
      <p>{exportCode}</p>
    </AppPanel>
  </SiteLayout>;
}
