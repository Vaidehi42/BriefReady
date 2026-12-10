/* BriefReady · sample request for the "Try a sample" button (no typing needed). */
(function () {
  'use strict';
  const BR = (globalThis.BR = globalThis.BR || {});
  BR.sample = {
    title: 'Bakery website (sample)',
    text:
      'Hi! We run a small bakery and need a modern website quickly. ' +
      'It should have a home page, a menu page and a contact form, a photo gallery, and maybe online orders if possible. ' +
      'Up to 2 rounds of revisions are fine. ' +
      'We will use WordPress or Shopify, whichever is cheaper. ' +
      'We will provide all the text and photos, and you will also write the text for the menu. ' +
      'Budget is around $2,000. Please have it live by next month, definitely before 15 January 2026.',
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
