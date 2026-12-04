---
name: reservoir-evidence-retrieval
description: ECLIPSE/CMG/tNavigator版本语法、关键字、案例证据检索时使用。
---

# 手册与案例

# 资料与适用范围

基础包不包含商业手册、私有案例或本地知识索引。仅当用户提供并授权访问实际资料目录后，核对版本与文件是否存在；不可声称已在用户电脑上发现下列手册：
- EclipseReferenceManual.pdf：目标版本关键字、记录、默认值。
- EclipseTechnicalDescription.pdf：物理模型和离散/求解定义。
- EclipseUserGuide.pdf：工程工作流。
- FileFormatsReferenceManual.pdf：文件结构。
用户若提供 HTML 手册目录，按具体关键字读取，不把目录发现当作已读完整手册。
使用用户提供的案例前核对实际输入、来源、版本与模拟器；IX、ECLIPSE 等案例不得混用。案例适合工具验证，不是现场预测正确性的证明。
CMG/tNavigator手册与现场案例尚未建立索引，禁止猜测其已提供。

2026-11-15检索的官方参考：
- https://opm-project.org/?page_id=955 ：OPM Flow手册入口；具体语义按版本手册核实，不直接等同商业ECLIPSE。
- https://www.sintef.no/en/software/mrst/ ：MRST研究工具，含集合与伴随相关能力；不随本基础包提供。
- https://www.sintef.no/en/publications/publication/1956098/ ：MRST集合模拟，用于不确定性、历史拟合及不确定性下优化的设计参考。

证据记录包括来源文件/URL、版本、章节或页码、检索时间、适用模拟器和结论。手册优先解决语法与语义；论文支持方法，案例支持特定输入下的行为。大模型知识用于组织和提出假设，不能替代版本化引用。

2026-11-16补充：
- https://ert.readthedocs.io/en/17.1.6/theory/ensemble_based_methods.html ：ES-MDA观测误差膨胀与各轮倒数和为1的条件；这是固定旧版本理论参考，不用作当前CLI语法。
- https://ert.readthedocs.io/en/latest/about/release_notes.html ：ERT版本升级会改变配置与更新接口，接入时固定版本。
- https://www.cmgl.ca/resources/cmg-101-simulation-workflow-made-easy/ ：CMG官方工作流参考，不代表本库实现CMOST算法。
- https://www.rfdyn.com/module/reservoir-performance/ ：产能分析模块不等于全物理数值模拟历史拟合，避免产品能力混淆。

如另行配置知识索引，其位置由用户的知识服务配置决定，仅本地保存，不进入发布包。索引完成不等于人工通读所有条目；使用命中文本后按路径核对全文和文件摘要。
