/* BriefReady · sample request for the "Try a sample" button (no typing needed). */
(function () {
  'use strict';
  const BR = (globalThis.BR = globalThis.BR || {});
  BR.sample = {
    title: 'UrbanThread online store (sample)',
    text:
      'Hi! We are launching an e-commerce store for our clothing brand and need a modern online store quickly. ' +
      'Customers should be able to browse our product catalogue, add items to a shopping cart, and complete checkout with online payment. ' +
      'We will use Shopify or WooCommerce, whichever is cheaper. ' +
      'Up to 2 rounds of revisions are fine. ' +
      'Budget is around $3,500. Please have it live by next month, definitely before 15 January 2026.',
    EXAMPLES: [
      { label: 'One-line request', text: 'Build a modern website quickly' },
      { label: 'Mobile app idea', text: 'We want an app for our gym members where they can book classes and see their progress. It should be simple and user-friendly. Launch in Q3. Budget is flexible.' },
      { label: 'Clear request', text: 'We need a 5-page WordPress website (Home, About, Services, Gallery, Contact) for our dental clinic with a contact form and appointment booking. We will provide all text and photos. Budget is $3,500. It must be live by 30 September 2027. We have our own hosting and domain. Up to 2 rounds of revisions.' }
    ],
    run: function () {
      return BR.pipeline.analyze(BR.sample.text);
    }
  };
  BR.examples = BR.sample.EXAMPLES;
})();
