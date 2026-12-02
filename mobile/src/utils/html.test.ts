import assert from 'node:assert/strict';
import test from 'node:test';
import { escapeHtml } from './html';

test('escapes user-supplied values before embedding them in generated PDFs', () => {
  assert.equal(
    escapeHtml(`<script>alert("x")</script> & 'text'`),
    '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;text&#39;'
  );
});
