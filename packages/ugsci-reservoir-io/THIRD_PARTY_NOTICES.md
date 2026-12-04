# Third-party dependencies and fixture provenance

This library calls separately installed dependencies. Their source code,
licenses and scientific data are not vendored in this package. Each dependency
retains its own license; this document does not relicense it.

| Project | Upstream source | Role |
| --- | --- | --- |
| res2df | https://github.com/equinor/res2df | Eclipse table extraction and INCLUDE generation |
| OPM | https://github.com/OPM/opm-common | Parser used by res2df |
| rsimpy | https://github.com/TiagoCAAmorim/simpython | CMG ALL arrays and SR3 time series |
| XTGeo | https://github.com/equinor/xtgeo | Structured geometry and grid properties |
| resdata | https://github.com/equinor/resdata | Eclipse-compatible summary vectors |
| NumPy | https://numpy.org | Numerical arrays and comparison |
| pandas | https://pandas.pydata.org | Tabular data |
| Apache Arrow | https://arrow.apache.org | Parquet interchange |
| Pydantic | https://docs.pydantic.dev | Typed JSON contracts |
| filelock | https://github.com/tox-dev/filelock | Cooperative file locking |

rsimpy is pinned to commit `532d272ba771b9093330e8bb23ebcf8cc83335ad`.
Its optional dashboard dependencies are required by its eager SR3 reader imports;
this library does not start a dashboard server. xarray is constrained to the
2025 release family for compatibility with that commit.

The optional integration-test download comes from
`tests/sr3/dat_mini3d/mini3d.sr3` in that exact upstream commit.
SHA-256: `a7b216101dd0e86f7fd8bd3aaa2280363c540101f985423d9c15324a0487b1d8`.
The fetch script stores it under `.cache/fixtures`; wheel and sdist exclude it.
No commercial manual, user model or local UGSci visualization dataset is included.

Implementation references include res2df's documentation on reading standalone
table strings before dimension inference, OPM's root-directory INCLUDE handling,
and the public APIs of the pinned libraries. These references are recorded to
make future dependency upgrades reviewable.

The optional deckcheck adapter executes an externally supplied, host-trusted
Python checker. Its source, keyword table and manual-derived rule files are not
vendored or redistributed in this package. The adapter records their SHA-256
fingerprints at execution time; the external installation retains its own provenance.
