import type { CareerDna } from '../types/radar';

export interface ExtensionFileBundle {
  manifestJson: string;
  popupHtml: string;
  popupJs: string;
  contentJs: string;
  readmeMd: string;
}

export function buildAutofillProfilePayload(dna: CareerDna) {
  const parts = (dna.fullName || '').trim().split(/\s+/);
  const firstName = parts[0] || '';
  const lastName = parts.slice(1).join(' ');
  const latestEdu = dna.education[0];
  return {
    fullName: dna.fullName || '',
    firstName,
    lastName,
    email: dna.contact?.email || '',
    phone: dna.contact?.phone || '',
    location: dna.contact?.location || dna.residenceCountry || '',
    linkedin: dna.contact?.linkedin || '',
    github: dna.contact?.github || '',
    portfolio: dna.contact?.portfolio || dna.contact?.website || '',
    university: latestEdu?.institution || '',
    degree: latestEdu?.degree || '',
    graduationYear: latestEdu?.endYear || '',
    skills: dna.skills.slice(0, 20),
    updatedAt: new Date().toISOString().slice(0, 10),
  };
}

export function generateChromeExtensionBundle(dna: CareerDna): ExtensionFileBundle {
  const profile = buildAutofillProfilePayload(dna);

  const manifestJson = JSON.stringify(
    {
      manifest_version: 3,
      name: 'Internship Radar Autofill',
      version: '1.0.0',
      description: 'One-click ATS autofill for Greenhouse, Lever, Ashby, and Workday using your exported Career DNA.',
      permissions: ['activeTab', 'scripting', 'storage'],
      action: {
        default_popup: 'popup.html',
        default_title: 'Autofill with Internship Radar',
      },
      content_scripts: [
        {
          matches: [
            'https://boards.greenhouse.io/*',
            'https://job-boards.greenhouse.io/*',
            'https://jobs.lever.co/*',
            'https://jobs.ashbyhq.com/*',
            'https://*.myworkdayjobs.com/*',
          ],
          js: ['content.js'],
        },
      ],
    },
    null,
    2,
  );

  const contentJs = `// Internship Radar Autofill — content script (Greenhouse, Lever, Ashby, Workday)
const IR_PROFILE = ${JSON.stringify(profile, null, 2)};

function setInputValue(el, value) {
  if (!el || !value) return false;
  const proto = Object.getPrototypeOf(el);
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor && descriptor.set) {
    descriptor.set.call(el, value);
  } else {
    el.value = value;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

function autofillApplicationForm(profile) {
  const data = profile || IR_PROFILE;
  const rules = [
    { match: /first.?name|given.?name|nombre$/i, value: data.firstName },
    { match: /last.?name|family.?name|apellido/i, value: data.lastName },
    { match: /full.?name|^name$/i, value: data.fullName },
    { match: /e.?mail|correo/i, value: data.email },
    { match: /phone|tel|mobile/i, value: data.phone },
    { match: /linkedin/i, value: data.linkedin },
    { match: /github/i, value: data.github },
    { match: /portfolio|website|url/i, value: data.portfolio },
    { match: /location|city|address|ciudad/i, value: data.location },
    { match: /school|university|universidad/i, value: data.university },
    { match: /degree|major|carrera/i, value: data.degree },
  ];
  let filled = 0;
  const fields = document.querySelectorAll('input[type="text"], input[type="email"], input[type="tel"], input[type="url"], input:not([type])');
  fields.forEach((input) => {
    if (input.value && input.value.trim().length > 0) return;
    const hint = [
      input.name || '',
      input.id || '',
      input.placeholder || '',
      input.getAttribute('aria-label') || '',
      input.getAttribute('autocomplete') || '',
    ].join(' ');
    for (const rule of rules) {
      if (rule.match.test(hint) && rule.value) {
        if (setInputValue(input, rule.value)) filled += 1;
        break;
      }
    }
  });
  return { filled };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === 'IR_AUTOFILL') {
    sendResponse(autofillApplicationForm(msg.profile));
  }
});
`;

  const popupHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { width: 260px; font-family: system-ui, sans-serif; padding: 14px; background: #0f172a; color: #f8fafc; margin: 0; }
    h1 { font-size: 14px; margin: 0 0 6px; }
    p { font-size: 11px; color: #94a3b8; margin: 0 0 12px; line-height: 1.4; }
    button { width: 100%; border: 0; border-radius: 8px; padding: 9px 12px; background: #2563eb; color: #fff; font-weight: 600; font-size: 12px; cursor: pointer; }
    #status { margin-top: 8px; font-size: 11px; color: #38bdf8; min-height: 16px; }
  </style>
</head>
<body>
  <h1>Internship Radar</h1>
  <p>Fill visible ATS fields using your saved Career DNA (${profile.fullName || 'Candidate'}).</p>
  <button id="fillBtn">Autofill this application</button>
  <div id="status"></div>
  <script src="popup.js"></script>
</body>
</html>`;

  const popupJs = `document.getElementById('fillBtn').addEventListener('click', async () => {
  const statusEl = document.getElementById('status');
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) return;
  chrome.tabs.sendMessage(tab.id, { type: 'IR_AUTOFILL' }, (res) => {
    if (chrome.runtime.lastError || !res) {
      statusEl.textContent = 'Open a Greenhouse, Lever, Ashby, or Workday job page first.';
      return;
    }
    statusEl.textContent = 'Filled ' + res.filled + ' field(s). Review before submitting.';
  });
});`;

  const readmeMd = `# Internship Radar Autofill Extension (Chrome / Edge / Brave)

1. Put manifest.json, popup.html, popup.js, and content.js into one folder.
2. Open chrome://extensions and enable Developer mode.
3. Click "Load unpacked" and select that folder.
4. Open any Greenhouse, Lever, Ashby, or Workday application and click the extension icon.
`;

  return { manifestJson, popupHtml, popupJs, contentJs, readmeMd };
}
