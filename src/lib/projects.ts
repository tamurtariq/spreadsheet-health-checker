const pageRoostVersion = 'v0.2.0';

export const pageRoost = {
  slug: 'pageroost', name: 'PageRoost', language: 'Rust', version: pageRoostVersion,
  icon: 'M3 4l13 6-5 7zM15 10l4-5 3 3-2 1-3 7-6 1M3 13l8 4M5 18l6 3 7-3',
  title: 'Firecracker microVMs for AI coding agents',
  summary: 'Run coding agents in local Firecracker microVMs. Edit private workspaces, export patches and reclaim idle memory. Connect Claude Code with the optional MCP adapter.',
  example: 'Use Bash on x86-64 Ubuntu with KVM and systemd.',
  command: `curl -fsSL https://github.com/tamurtariq/pageroost/releases/download/${pageRoostVersion}/get-pageroost.sh | bash`,
  evidence: 'docs/benchmarks.md', label: 'Read the memory and latency study',
};

export const projects = [
  pageRoost,
  {
    slug: 'patchtrial', name: 'PatchTrial', language: 'Python', version: 'v0.1.0a1',
    icon: 'M5 4v16m0-9h8a5 5 0 0 0 5-5V4m-3 13 3 3 4-5',
    title: 'Compare coding agent instructions with paired tests',
    summary: 'Test one change against the same tasks. Inspect wins, regressions and missing evidence before adopting a new instruction.',
    example: 'Run the offline demo in a Python 3.11+ virtual environment. It deliberately holds the proposed change and exits with code 1. Read the evidence before trying a live agent.',
    command: 'python -m pip install patchtrial==0.1.0a1\npatchtrial demo',
    evidence: 'docs/experiment.md', label: 'See the two-worktree experiment',
  },
  {
    slug: 'procbox', name: 'ProcBox', language: 'Go', version: 'v0.6.0-alpha.1',
    icon: 'M3 4h18v16H3zM7 9l3 3-3 3m6 0h4',
    title: 'Manage development servers across Git worktrees',
    summary: 'Check server readiness, track child processes and verify shutdown on Windows, Linux and WSL2.',
    example: 'Download the x64 release for your operating system and verify its checksum. After starting a job, use its name and run ID to check readiness. Shutdown verification reports whether the job ended and whether the port is free.',
    command: 'procbox --help',
    evidence: 'AGENT-TESTS.md', label: 'Read the Windows and WSL2 test results',
  },
  {
    slug: 'failrecall', name: 'FailRecall', language: 'Python', version: 'v0.5.0',
    icon: 'M4 5h16M4 10h11M4 15h6m4 2 2 2 5-6',
    title: 'Shorten test failure logs for coding agents',
    summary: 'Keep useful failure details in a shorter test report. Check what survived across pytest, Go, Node TAP, Jest, Vitest, Cargo and Maven.',
    example: 'In a Python 3.11+ virtual environment with Node 24, install the tagged source and run a local benchmark. The fixture deliberately fails tests to measure which names and diagnostics survive compression.',
    command: 'git clone --branch v0.5.0 --depth 1 https://github.com/tamurtariq/failrecall.git\ncd failrecall\npython -m pip install ".[tokens]"\nfailrecall bench --runner node --compress --tokens',
    evidence: 'benchmarks/v0.5/README.md', label: 'Inspect the repair benchmark',
  },
];
