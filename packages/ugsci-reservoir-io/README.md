# UGSci Reservoir IO

An independent Python library for reservoir input documents, numerical tables,
structured grids, grid properties and selected simulator results. The same core
is exposed as a Python API and schema-defined agent tools.

**Status: 0.1.0.** Capabilities are advertised per format, object and operation.
This package does not claim complete ECL/CMG case translation or native simulator
validation. See [architecture](docs/architecture.md), [format support](docs/formats.md)
and [agent integration](docs/agent-integration.md). The [verification record](docs/verification.md)
separates locally tested capabilities from the pending Linux res2df checks.
An optional [deckcheck integration](docs/deckcheck.md) adds advisory ECL diagnostics
through a host-configured external checker, without requiring a simulator license.

## Install

```bash
python -m pip install -e ".[dev,grid,arrow,summary]"
python -m pip install -e ".[cmg]"
# Linux: res2df requires OPM, whose current wheels do not support Windows.
python -m pip install -e ".[eclipse]"
```

The core does not import optional backends until an operation needs them.
Missing dependencies produce a structured `backend_unavailable` error.
The rsimpy dependency is pinned to its upstream commit, not an unrelated SimPy package.

## Python API

```python
from ugsci_reservoir_io import ReadOptions, ReservoirIO, WriteOptions

io = ReservoirIO()
receipt = io.convert(
    "PERMI.inc",
    "PERMX.grdecl",
    source_format="cmg-all",
    target_format="grdecl",
    kind="property",
    read_options=ReadOptions(shape=(10, 8, 4)),
    write_options=WriteOptions(keyword="PERMX"),
)
assert receipt.verified
```

Grid-property arrays have `(I, J, K)` shape. I varies fastest in serialized CMG
arrays. Target keywords, units, standard conditions and simulator semantics are
never guessed. Source files are preserved by the normal write/convert API.

## Optional static deck checks

```python
from ugsci_reservoir_io import DeckCheckBackend, DeckCheckOptions, ReservoirIO

io = ReservoirIO(checker=DeckCheckBackend(
    "/absolute/path/to/deckcheck",
    options=DeckCheckOptions(simulator="100", include_base="deck"),
))
report = io.check_deck("MODEL.DATA", format="eclipse-deck")
print(report.execution_status, report.error_count, report.warning_count)
```

The checker code and rule files stay outside the package. Reports preserve file/line
diagnostics, layer states and source/rule fingerprints. These are advisory checks;
`completed` does not imply simulator acceptance. The corresponding agent tool is
`reservoir_check_deck`; configuration belongs to the host, not model-generated arguments.

## Agent interface

```python
from ugsci_reservoir_io.agent import AgentTools

tools = AgentTools("/absolute/project")
schemas = tools.schemas()
result = tools.call("reservoir_inspect", {"path": "MODEL.DATA"})
```

```bash
ugsci-reservoir-io --schemas
ugsci-reservoir-io --workspace /absolute/project --request request.json
```

The CLI accepts `{ "tool": "reservoir_inspect", "arguments": { "path": "MODEL.DATA" } }`.
It emits one JSON result on stdout; dependency diagnostics go to stderr. Error
results use `ok: false` and a nonzero exit status. Preview output is bounded.

## Verification

```bash
python scripts/fetch_test_fixture.py
python scripts/verify.py core grid arrow cmg summary
# With UGSCI_DECKCHECK_DIR set to the trusted external tool directory:
python scripts/verify.py deckcheck
# In a Linux environment with the eclipse extra:
python scripts/verify.py eclipse
python -m ruff check src tests
python -m mypy src
python -m build
python scripts/check_artifacts.py
```

Integration profiles require their real dependencies and fail when unavailable.
They do not replace third-party parsers with mocks. Proprietary sample models,
local visualization caches and commercial manuals are not included in either
wheel or source distribution.

Run `python examples/workflow.py /path/to/new/output` for a real CMG-to-GRDECL
conversion with a selected-layer modification and a SHA-256 guarded text edit.
The example needs both `grid` and `cmg` extras and refuses to reuse an existing
output directory.

The first implementation is independent of the host application's release and
update system. It is not automatically registered as a QwenPaw plugin or published
to a package index. The Chinese architecture, support matrix and integration
guide linked above describe what is implemented and what remains unsupported.
