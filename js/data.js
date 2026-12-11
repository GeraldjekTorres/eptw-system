/* Mock data. Everything here is sample content for the UI prototype. */
const STATUS = {
  draft:     { label: 'Draft',        color: '#94A3B8' },
  submitted: { label: 'Submitted',    color: '#6366F1' },
  review:    { label: 'Under Review', color: '#F59E0B' },
  returned:  { label: 'Returned',     color: '#F97316' },
  hold:      { label: 'On Hold',      color: '#A855F7' },
  approved:  { label: 'Approved',     color: '#2563EB' },
  active:    { label: 'Active',       color: '#10B981' },
  suspended: { label: 'Suspended',    color: '#E11D48' },
  completed: { label: 'Completed',    color: '#0D9488' },
  closed:    { label: 'Closed',       color: '#64748B' },
  rejected:  { label: 'Rejected',     color: '#EF4444' },
  expired:   { label: 'Expired',      color: '#B45309' },
  cancelled: { label: 'Cancelled',    color: '#94A3B8' }
};

/* Each portal has its own secret link: index.html#/<key>/dashboard
   Only the SHA-256 hash of each key is stored here, so the links cannot be read from the source.
   This hides the portals; it is not real security. A live system must check access on the server. */
const PERSONAS = {
  requester: { userId: 'u1', label: 'Requester', icon: 'user',
    keyHash: 'a68ce9972d51bf206b99ee9aebd4d47e33254761398b197b7c04ddab59857eb0',
    pages: ['requests', 'tracking', 'new'] },
  approver:  { userId: 'u4', label: 'Approver',  icon: 'shieldCheck',
    keyHash: '9aa5610ead57492b245ec6ea00c8a06a060b8d432c73f24d70b23e49409be658',
    pages: ['queue', 'history', 'lifecycle'] },
  security:  { userId: 'u7', label: 'Security',  icon: 'scan',
    keyHash: '1ba6c023ed4de02442e45d7d5b51b9b17540346c7090f52470a8aeefb6be1844',
    pages: ['approved', 'verify', 'gatelog'] },
  admin:     { userId: 'u8', label: 'Admin',     icon: 'settings',
    keyHash: '4e499bdb77214bffee6c0eaeb6adeb5a00e4f68b7f6b16717c96df7679bd27c9',
    pages: ['users', 'roles', 'locations', 'activities', 'forms', 'rules', 'workflow', 'documents', 'reports', 'audit', 'settings'] }
};
const AUTH_PAGES = ['login', 'register', 'forgot'];
const SHARED_PAGES = ['dashboard', 'notifications', 'profile', 'permit', 'print'];

const PRECHECKS = [
  'Toolbox meeting conducted with all listed personnel',
  'Work area inspected and barricaded',
  'Required PPE verified on site',
  'Controls listed in linked permits are in place',
  'Emergency contacts and muster point communicated'
];

function seedData() {
  const users = [
    { id: 'u1', name: 'Gerald Torres',  email: 'gerald.torres@company.com',  dept: 'Facilities',  role: 'Requester',       color: '#2563EB', status: 'Active' },
    { id: 'u2', name: 'Maria Santos',   email: 'maria.santos@company.com',   dept: 'Operations',  role: 'Site Supervisor', color: '#DB2777', status: 'Active' },
    { id: 'u3', name: 'Jun Reyes',      email: 'jun.reyes@company.com',      dept: 'Projects',    role: 'Project Owner',   color: '#7C3AED', status: 'Active' },
    { id: 'u4', name: 'Angela Cruz',    email: 'angela.cruz@company.com',    dept: 'OSH',         role: 'OSH',             color: '#059669', status: 'Active' },
    { id: 'u5', name: 'Paolo Mendoza',  email: 'paolo.mendoza@company.com',  dept: 'Operations',  role: 'Area Owner',      color: '#D97706', status: 'Active' },
    { id: 'u6', name: 'Liza Bautista',  email: 'liza.bautista@company.com',  dept: 'Engineering', role: 'Engineering',     color: '#0891B2', status: 'Active' },
    { id: 'u7', name: 'Ramon Dela Cruz', email: 'ramon.delacruz@company.com', dept: 'Security',   role: 'Security',        color: '#475569', status: 'Active' },
    { id: 'u8', name: 'Carla Villanueva', email: 'carla.v@company.com',      dept: 'IT',          role: 'Admin',           color: '#E11D48', status: 'Active' },
    { id: 'u9', name: 'Mark Aquino',    email: 'mark.aquino@company.com',    dept: 'Maintenance', role: 'Requester',       color: '#4F46E5', status: 'Active' },
    { id: 'u10', name: 'Ella Navarro',  email: 'ella.navarro@company.com',   dept: 'Maintenance', role: 'Requester',       color: '#0D9488', status: 'Pending' },
    { id: 'u11', name: 'Noel Garcia',   email: 'noel.garcia@company.com',    dept: 'Maintenance', role: 'Requester',       color: '#9333EA', status: 'Active' }
  ];

  const activities = [
    { id: 'hot', name: 'Hot Work', code: 'HW', icon: 'flame', color: '#F97316', enabled: true,
      desc: 'Welding, cutting, grinding or anything that produces sparks or open flame.',
      permit: 'Hot Work Permit',
      fields: [
        { id: 'h1', label: 'Activity description', type: 'textarea', required: true },
        { id: 'h2', label: 'Fire prevention measures', type: 'checklist', required: true, options: ['Fire extinguisher on standby', 'Combustibles removed within 11 m', 'Fire blankets in place', 'Smoke detectors isolated by authorized person'] },
        { id: 'h3', label: 'Fire watch personnel', type: 'text', required: true }
      ],
      docs: ['Hot Work competency certificate'] },
    { id: 'height', name: 'Working at Heights', code: 'WAH', icon: 'height', color: '#8B5CF6', enabled: true,
      desc: 'Work where a person could fall, including scaffolds, ladders and roofs.',
      permit: 'Working at Heights Permit',
      fields: [
        { id: 'w1', label: 'Working height (meters)', type: 'number', required: true },
        { id: 'w2', label: 'Fall protection equipment', type: 'checklist', required: true, options: ['Full body harness', 'Lifeline / anchor point', 'Guard rails', 'Safety net'] },
        { id: 'w3', label: 'Rescue arrangements', type: 'textarea', required: true }
      ],
      docs: ['Working at Heights training certificate'] },
    { id: 'confined', name: 'Confined Space Entry', code: 'CSE', icon: 'box', color: '#0EA5E9', enabled: true,
      desc: 'Entry into tanks, pits, ducts or other enclosed spaces.',
      permit: 'Confined Space Entry Permit',
      fields: [
        { id: 'c1', label: 'Space identification', type: 'text', required: true },
        { id: 'c2', label: 'Atmospheric testing requirements', type: 'select', required: true, options: ['Continuous monitoring', 'Pre-entry test only', 'Pre-entry and hourly test'] },
        { id: 'c3', label: 'Standby personnel', type: 'text', required: true },
        { id: 'c4', label: 'Rescue plan', type: 'textarea', required: true }
      ],
      docs: ['Confined Space competency certificate'] },
    { id: 'electrical', name: 'Electrical Isolation', code: 'LOTO', icon: 'zap', color: '#EAB308', enabled: true,
      desc: 'Isolation and lock-out / tag-out of energized equipment.',
      permit: 'Electrical Isolation / LOTO Permit',
      fields: [
        { id: 'e1', label: 'Equipment identification', type: 'text', required: true },
        { id: 'e2', label: 'Isolation requirements', type: 'textarea', required: true },
        { id: 'e3', label: 'Authorized personnel', type: 'text', required: true }
      ],
      docs: ['LOTO authorization record'] }
  ];

  const generalDocs = ['Job Safety Analysis / Risk Assessment', 'Method Statement / Safe Work Procedure'];

  const workflow = [
    { id: 's1', name: 'Project Owner', role: 'Project Owner', userId: 'u3', desc: 'Verify work necessity and scope alignment.', mandatory: false },
    { id: 's2', name: 'Area Owner', role: 'Area Owner', userId: 'u5', desc: 'Confirm site availability and SIMOPS conflicts.', mandatory: false },
    { id: 's3', name: 'Engineering Department', role: 'Engineering', userId: 'u6', desc: 'Review technical requirements, tie-ins and LOTO.', mandatory: true },
    { id: 's4', name: 'OSH Department', role: 'OSH', userId: 'u4', desc: 'Assess hazards, controls and qualifications.', mandatory: true },
    { id: 's5', name: 'Security Department', role: 'Security', userId: 'u7', desc: 'Grant site access for personnel and equipment.', mandatory: true }
  ];

  const locations = [
    { id: 'l1', building: 'Plant Building A', floors: 'Ground, 2F, Roof deck', zones: 8 },
    { id: 'l2', building: 'Plant Building B', floors: 'Ground, 2F', zones: 5 },
    { id: 'l3', building: 'Utility Yard', floors: 'Ground', zones: 4 },
    { id: 'l4', building: 'Warehouse 1', floors: 'Ground, Mezzanine', zones: 6 },
    { id: 'l5', building: 'Admin Building', floors: 'Ground to 4F', zones: 10 }
  ];

  const sampleForms = {
    hot: { h1: 'Welding of replacement pipe supports.', h2: ['Fire extinguisher on standby', 'Fire blankets in place'], h3: 'Noel Garcia' },
    height: { w1: '6', w2: ['Full body harness', 'Lifeline / anchor point'], w3: 'Rescue kit staged at ground level with two trained responders.' },
    confined: { c1: 'Tank T-204', c2: 'Continuous monitoring', c3: 'Mark Aquino', c4: 'Tripod and retrieval line at manway.' },
    electrical: { e1: 'MCC-02 Feeder 7', e2: 'Rack out breaker, apply lock and tag, verify zero energy.', e3: 'Liza Bautista' }
  };

  const stageNames = workflow.map(s => s.name);
  const mk = (n, title, building, zone, acts, status, stage, start, end, requester = 'u1', extra = {}) => {
    const id = `PTW-2026-${String(n).padStart(4, '0')}`;
    const forms = {};
    acts.forEach(a => forms[a] = sampleForms[a]);
    const history = [];
    if (status !== 'draft') {
      history.push({ action: 'submitted', by: requester, at: `2026-12-0${1 + (n % 5)}T08:15`, comment: '', rev: 1 });
      for (let i = 0; i < stage; i++) {
        history.push({ action: 'approved', stage: stageNames[i], by: workflow[i].userId, at: `2026-12-0${3 + Math.min(i, 5)}T${10 + i}:20`, comment: i === 3 ? 'Controls are adequate. Keep fire watch for 30 minutes after work.' : '', rev: 1 });
      }
    }
    const docs = {};
    if (status !== 'draft') {
      [...generalDocs, ...acts.flatMap(a => activities.find(x => x.id === a).docs)].forEach(d => {
        docs[d] = { name: d.replace(/[^a-z0-9]+/gi, '_') + '.pdf', size: `${180 + (d.length * 7)} KB` };
      });
    }
    return Object.assign({
      id, title, scope: `${title}. Includes site preparation, execution, housekeeping and turnover to the area owner.`,
      building, floor: 'Ground', zone, asset: '', requester, supervisor: 'u2',
      personnel: ['u2', 'u9', 'u11'], start, end, from: '08:00', to: '17:00',
      activities: acts, forms, docs, status, stage, revision: 1, history,
      flow: workflow.map(s => ({ ...s }))
    }, extra);
  };

  const permits = [
    mk(18, 'Pipe support welding at cooling tower', 'Utility Yard', 'Zone U-2', ['hot', 'height'], 'review', 3, '2026-12-14', '2026-12-16'),
    mk(17, 'Roof exhaust fan replacement', 'Plant Building A', 'Roof deck R-1', ['height', 'electrical'], 'review', 3, '2026-12-15', '2026-12-15', 'u9'),
    mk(16, 'Storage tank internal inspection', 'Utility Yard', 'Zone U-4', ['confined'], 'review', 2, '2026-12-18', '2026-12-19', 'u11'),
    mk(15, 'MCC-02 breaker maintenance', 'Plant Building B', 'Electrical Room 2F', ['electrical'], 'review', 1, '2026-12-17', '2026-12-17'),
    mk(14, 'Warehouse racking repair', 'Warehouse 1', 'Aisle 4', ['hot'], 'submitted', 0, '2026-12-21', '2026-12-22', 'u9'),
    mk(13, 'Lobby ceiling lighting upgrade', 'Admin Building', 'Main Lobby', ['height'], 'active', 5, '2026-12-09', '2026-12-12'),
    mk(12, 'Boiler room valve replacement', 'Plant Building A', 'Boiler Room', ['hot', 'confined'], 'active', 5, '2026-12-10', '2026-12-11', 'u11'),
    mk(11, 'Perimeter fence welding', 'Utility Yard', 'North Gate', ['hot'], 'approved', 5, '2026-12-11', '2026-12-12'),
    mk(10, 'AHU filter and motor servicing', 'Admin Building', '4F Mechanical Room', [], 'returned', 1, '2026-12-20', '2026-12-20'),
    mk(9, 'Compressor pad civil works', 'Utility Yard', 'Zone U-1', [], 'hold', 2, '2026-12-22', '2026-12-26', 'u9'),
    mk(8, 'Skylight panel cleaning', 'Warehouse 1', 'Roof', ['height'], 'completed', 5, '2026-12-03', '2026-12-04'),
    mk(7, 'Sump pit desilting', 'Plant Building B', 'Pit P-3', ['confined'], 'closed', 5, '2026-11-24', '2026-11-25', 'u11'),
    mk(6, 'Temporary power for annual event', 'Admin Building', 'Parking Area', ['electrical'], 'rejected', 3, '2026-11-28', '2026-11-28'),
    mk(19, 'Chiller line insulation repair', 'Plant Building A', '2F Chiller Area', ['height'], 'draft', 0, '2026-12-28', '2026-12-29')
  ];
  const note = (id, action, stageIdx, comment) => {
    const p = permits.find(x => x.id === id);
    p.history.push({ action, stage: stageNames[stageIdx], by: workflow[stageIdx].userId, at: '2026-12-08T15:40', comment, rev: 1 });
  };
  note('PTW-2026-0010', 'returned', 1, 'Please specify the exact working hours and attach the updated method statement.');
  note('PTW-2026-0009', 'hold', 2, 'Waiting for underground utility drawing confirmation.');
  note('PTW-2026-0006', 'rejected', 3, 'Load calculation not provided. Resubmit as a new application.');

  return {
    users, activities, generalDocs, workflow, locations, permits,
    workflowVersion: 3, formVersion: 2, requireApproval: false,
    notifications: [
      { id: 'n1', title: 'PTW-2026-0010 was returned for revision', body: 'Area Owner: Please specify the exact working hours.', at: '2026-12-10T09:12', read: false, permit: 'PTW-2026-0010', icon: 'undo' },
      { id: 'n2', title: 'PTW-2026-0018 is now with OSH Department', body: 'Engineering Department approved the technical review.', at: '2026-12-09T16:45', read: false, permit: 'PTW-2026-0018', icon: 'checkCircle' },
      { id: 'n3', title: 'PTW-2026-0013 expires in 2 days', body: 'Request an extension if work will continue past Dec 12.', at: '2026-12-10T07:00', read: false, permit: 'PTW-2026-0013', icon: 'clock' },
      { id: 'n4', title: 'Site access granted for PTW-2026-0011', body: 'Complete pre-work safety checks before starting.', at: '2026-12-08T11:30', read: true, permit: 'PTW-2026-0011', icon: 'shieldCheck' }
    ],
    entries: [
      { id: 'e1', userId: 'u11', permit: 'PTW-2026-0012', in: '2026-12-10T08:04', out: null },
      { id: 'e2', userId: 'u9', permit: 'PTW-2026-0013', in: '2026-12-10T08:11', out: null },
      { id: 'e3', userId: 'u2', permit: 'PTW-2026-0013', in: '2026-12-10T08:13', out: '2026-12-10T12:02' }
    ],
    audit: [
      { at: '2026-12-10T08:04', userId: 'u7', action: 'Recorded site entry', target: 'PTW-2026-0012' },
      { at: '2026-12-09T16:45', userId: 'u6', action: 'Approved stage Engineering Department', target: 'PTW-2026-0018' },
      { at: '2026-12-09T14:10', userId: 'u8', action: 'Published approval workflow v3', target: 'Default workflow' },
      { at: '2026-12-08T15:40', userId: 'u5', action: 'Returned for revision', target: 'PTW-2026-0010' },
      { at: '2026-12-08T11:30', userId: 'u7', action: 'Granted site access', target: 'PTW-2026-0011' }
    ],
    draft: null
  };
}
