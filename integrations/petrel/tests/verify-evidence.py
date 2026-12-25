"""Run read-only cross-checks, simulating substitutions only in a private scratch folder."""

import argparse
import json
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import verify_study as audit


def exercises(folder, scratch):
    items = audit.files(folder)
    digests = {k: audit.sha(v) for k, v in items.items()}
    audit.check_evidence(items, digests)
    batches = audit.check_models(items, digests)
    blocked = []
    with TemporaryDirectory(dir=scratch) as tmp:

        def reject(label, fn, key, change=None):
            paths = items.copy()
            checks = digests.copy()
            if change:
                data = audit.read(items[key])
                change(data)
                replacement = Path(tmp) / (str(len(blocked)) + ".json")
                replacement.write_text(json.dumps(data), encoding="utf-8")
                paths[key] = replacement
                # Bypass the outer, whole-directory hash test; verify the
                # internal links break even with the replacement's own digest.
                checks[key] = audit.sha(replacement)
            else:
                checks[key] = "f" * 64
            try:
                if fn is audit.check_models:
                    fn(paths, checks)
                else:
                    fn(paths, checks, batches)
            except ValueError as exc:
                blocked.append({"case": label, "reason": str(exc)})
            else:
                raise AssertionError("missed substitution: " + label)

        for key in (
            "接口与步骤速查.html",
            "Petrel-Ocean-2022.2.tsv",
            "Petrel-tools.json",
        ):
            reject("接口速查 " + key, audit.check_catalog, audit.CATALOG + key)
        reject(
            "草稿未导入工作台",
            audit.check_catalog,
            audit.CATALOG_LOG,
            lambda d: d.update(workbench=False),
        )
        reject(
            "原生草稿被执行",
            audit.check_catalog,
            audit.CATALOG_LOG,
            lambda d: d.update(executed=True),
        )
        reject(
            "直接填参草稿丢失断点",
            audit.check_catalog,
            audit.DRAFTS + "ConvertHorizonToSurface.json",
            lambda d: d.update(breakpoints=[]),
        )
        reject(
            "需绑定草稿带入工作流 ID",
            audit.check_catalog,
            audit.DRAFTS + "DefineObjectiveFunction.json",
            lambda d: d["steps"][0]["params"].update(workflow_id="replaced"),
        )
        reject(
            "井点交叉核对的源文件",
            audit.check_points,
            audit.POINT_PROOF,
            lambda d: d.update(points_sha256="9" * 64),
        )
        reject(
            "井点越界计数",
            audit.check_points,
            audit.POINT_PROOF,
            lambda d: d["summary"].update(outside=0),
        )
        reject(
            "井点峰值三维差",
            audit.check_points,
            audit.POINT_PROOF,
            lambda d: next(iter(d["wells"].values())).update(max_delta_m=[0, 0, 0]),
        )
        reject(
            "同时排井试验使用了错误的井",
            audit.check_points,
            audit.POINT_STUDY + "results.json",
            lambda d: next(iter(d["batches"].values()))["trials"]["without_three"][
                "excluded"
            ].pop(),
        )
        reject(
            "井点试算体积变更",
            audit.check_points,
            audit.POINT_STUDY + "results.json",
            lambda d: next(iter(d["batches"].values()))["trials"]["without_three"][
                "qc"
            ].update(pore_volume_m3=5.0),
        )
        reject(
            "多轮编排重新打开失败",
            audit.check_resume,
            audit.UI + "/多轮编排.json",
            lambda d: d.update(reloaded=False),
        )
        reject(
            "新版本区间复算软件版本错误",
            audit.check_resume,
            audit.UI + "/区间全量复算.json",
            lambda d: d.update(version="1.6.4"),
        )
        for k in (
            "模型/AI-D3-D4/ocean_grid.tsv",
            "模型/AI-D1-D5/qc.json",
            "网格兼容/手工-D3-D4/model-mapaxes.grdecl",
        ):
            reject("摘要 " + k, audit.check_models, k)
        for k in (
            audit.ZIP,
            "模型/AI-D3-D4/run.json",
            next(t for t in digests if t.startswith("流程/")),
        ):
            reject("关联 " + k, audit.check_replay, k)
        reject(
            "复跑断点",
            audit.check_replay,
            "检查/流程复跑/AI-D3-D4.json",
            lambda d: d.update(breakpoints=[1, 3, 4, 5, 6]),
        )
        reject(
            "空目录复算记录",
            audit.check_replay,
            audit.REPLAY + "/AI-D3-D4.json",
            lambda d: d.update(checkpoints_reused=1),
        )
        reject(
            "AI 编排已执行",
            audit.check_replay,
            audit.UI + "/AI编排回归.json",
            lambda d: d["cases"][0].update(executed=True),
        )
        reject(
            "交接标识",
            audit.check_exchange,
            "模型/AI-D3-D4-轨迹1cm/export.json",
            lambda d: d.update(batch_sha256="f" * 64),
        )
        reject(
            "交接井文件摘要",
            audit.check_exchange,
            "模型/AI-D3-D4-轨迹1cm/ocean_wells.tsv",
        )
        reject(
            "逐井组合情景数",
            audit.check_support,
            "检查/逐井单位组合/插件复算.json",
            lambda d: d["verified"]["AI-D3-D4"]["comparisons"].pop(),
        )
        reject(
            "逐井全量复算孔隙体积",
            audit.check_support,
            "检查/逐井单位组合/插件复算.json",
            lambda d: d["verified"]["AI-D2-D5"]["rebuilt"][0].update(pore_volume_m3=1),
        )
        reject(
            "井头对照",
            audit.check_support,
            "检查/井头交叉核对/trial-AI-D3-D4.json",
            lambda d: d["remove"].update(source_run="f" * 16),
        )
        reject(
            "轨迹误差",
            audit.check_sampling,
            "检查/井轨迹导出/metrics.json",
            lambda d: d["schemes"]["0.01+markers"]["accuracy"][
                "linear_after_tsv"
            ].update(distance_m=1),
        )
        reject(
            "实际运行节点",
            audit.check_sampling,
            "检查/5173-1.6.1/井轨迹导出/verified.json",
            lambda d: d["cases"]["manual"].update(dispatches=[8, 9]),
        )
        reject(
            "综合案例误用同一批次",
            audit.check_combined,
            audit.COMBINED_UI + "/组合断点.json",
            lambda d: d.update(compared=d["run_id"]),
        )
        reject("旧版试算与扩展不符", audit.check_combined, audit.COMBINED_ZIP)
        reject(
            "草稿重载丢失批次",
            audit.check_resume,
            audit.RESUME + "verified.json",
            lambda d: d["rounds"][5].update(pinned=False),
        )
        reject(
            "区间外节点执行",
            audit.check_resume,
            audit.RESUME + "verified.json",
            lambda d: d.update(local_steps=[6, 7, 8, 9]),
        )
        reject(
            "区间复算错误复用前置阶段",
            audit.check_resume,
            audit.RESUME + "replayed.json",
            lambda d: d.update(checkpoints_reused=6),
        )
        reject(
            "派生网格摘要变化", audit.check_resume, audit.RESUME + "派生模型/grid.npz"
        )
        reject(
            "派生网格坐标副本",
            audit.check_resume,
            audit.RESUME + "model-mapaxes.grdecl",
        )
        reject(
            "两次区间运行误用同一记录",
            audit.check_resume,
            audit.RESUME + "前一次分支记录.json",
            lambda d: d.update(
                run_id=audit.read(items[audit.RESUME + "range.json"])["run_id"]
            ),
        )
        reject(
            "井控空间留块偏移变化",
            audit.check_holdouts,
            "检查/井控估计留出对照/results.json",
            lambda d: d["cases"]["AI-D3-D4"]["cases"][6].update(
                offset_fraction=[0.75, 0]
            ),
        )
        reject(
            "整井留出分数变化",
            audit.check_holdouts,
            "检查/井控估计留出对照/results.json",
            lambda d: d["cases"]["AI-D3-D4"]["cases"][0]["poro"]["score"].update(
                simple=0.01
            ),
        )
        reject(
            "绝对坐标反向转换副本",
            audit.check_models,
            "网格兼容/AI-D2-D5-多砂组限距/model-absolute.grdecl",
        )

        reject(
            "前一批次的执行回执被当成本次",
            audit.check_replay,
            audit.FRESH + "断点执行.json",
            lambda d: d.update(run_id=batches["AI-D3-D4-轨迹1cm"][0]["run_id"]),
        )
        reject(
            "全程 AI 流程绑定旧批次",
            audit.check_replay,
            audit.FRESH + "双版本导出.json",
            lambda d: d["plan"]["steps"][1]["params"].update(checkpoint="0" * 16),
        )
        reject(
            "第十份流程调试回执复用缓存",
            audit.check_replay,
            audit.REPLAY + "/" + audit.LATEST + ".json",
            lambda d: d.update(checkpoints_reused=9),
        )
        reject(
            "跨批换入旧版 EPC 摘要",
            audit.check_resqml,
            "RESQML/downloads.json",
            lambda d: d["00-D34-Latest"].update(
                petrel2022=d["01-D34-AI-1cm"]["petrel2022"]
            ),
        )
        reject(
            "井的控制点丢失",
            audit.check_resqml,
            audit.QA + "016/00-D34-Latest.readback.json",
            lambda d: next(iter(d["wells"].values())).update(count=2),
        )
        reject(
            "旧连接器警告",
            audit.check_resqml,
            audit.QA + "016/00-D34-Latest.check.json",
            lambda d: d.update(native_warning_count=1),
        )
        reject(
            "属性体积计算不一致",
            audit.check_resqml,
            audit.QA + "quality.json",
            lambda d: d["00-D34-Latest"]["reference"].update(pore_volume_m3=1),
        )
        reject(
            "井中点轨迹回读超限",
            audit.check_resqml,
            audit.QA + "quality.json",
            lambda d: d["00-D34-Latest"].update(max_midpoint_error_m=2),
        )
        reject(
            "错误版外部引用类型",
            audit.check_resqml,
            audit.QA + "结构/00-D34-Latest-petrel2022.json",
            lambda d: d["metrics"].update(external_part_type="eml"),
        )
        reject(
            "交换包 HDF 指向错误载荷",
            audit.check_resqml,
            audit.QA + "结构/00-D34-Latest-eml.json",
            lambda d: d["files"].update({".h5": "0" * 64}),
        )
        reject(
            "漏掉批次过期保护",
            audit.check_resqml,
            audit.FRESH + "双版本导出.json",
            lambda d: d.update(stale="OK"),
        )
        reject(
            "GRDECL 未应用局部原点",
            audit.check_resdata,
            "检查/resdata/readback.json",
            lambda d: d["results"][0]["mapaxes"].update(mapaxes_once=False),
        )
        reject(
            "区间模型的活动格不匹配",
            audit.check_resdata,
            "检查/resdata/readback.json",
            lambda d: d["results"][-1]["absolute"].update(actnum_exact=False),
        )

        reject(
            "桌面工程缺失文件",
            audit.check_native,
            audit.NATIVE + "D34-5173/before-reopen.json",
            lambda d: d.pop("D34-5173.ptd/Data.ptd"),
        )
        reject(
            "桌面误用独立引擎状态",
            audit.check_native,
            audit.NATIVE + "D34-5173/engine-exit.json",
            lambda d: d.update(clean_shutdown=True),
        )
        reject("工程归档替换", audit.check_native, "Petrel工程/Native-AI.zip")
        reject("分层文件替换", audit.check_native, "Petrel工程/ocean_tops.tsv")
        reject(
            "实测井分层误补点",
            audit.check_native,
            audit.NATIVE + "Native-AI/import-tops.json",
            lambda d: d["objects"][0].update(missing_pairs=0),
        )
        reject(
            "旧版断点丢失",
            audit.check_native,
            audit.NATIVE_FLOW + "full.json",
            lambda d: d["breakpoints"].pop(),
        )
        reject(
            "错误的重复结果", audit.check_repeats, audit.REPEAT + "8线程/latest.json"
        )
        reject(
            "八线程复算清单被替换",
            audit.check_repeats,
            audit.CURRENT_REPEAT + "8线程/manual.audit.json",
        )
        reject("基准安装包替换", audit.check_release, audit.RELEASE_ZIP)
        reject("工作台先前桥接包替换", audit.check_release, audit.RELEASE_PIPE)
        reject(
            "断点之外发生写入",
            audit.check_release,
            audit.RELEASE_AI + "verified.json",
            lambda d: d.update(project_writes=1),
        )
        reject(
            "复用旧的固定批次",
            audit.check_release,
            audit.RELEASE_UI + "三套流程重载/manual.json",
            lambda d: d.update(run_id="0" * 16),
        )
        reject(
            "操作分组丢失",
            audit.check_extended,
            audit.SIX + "library.json",
            lambda d: d.pop(),
        )
        reject(
            "手工保存时遗漏断点",
            audit.check_extended,
            audit.SIX + "library-manual.json",
            lambda d: d.update(breakpoints=[]),
        )
        reject(
            "五组交接引用旧批次",
            audit.check_extended,
            audit.FIVE + "manual.json",
            lambda d: d["steps"][0]["params"].update(checkpoint="0" * 16),
        )
        reject(
            "测井曲线来源摘要替换",
            audit.check_extended,
            audit.NATIVE + "logs-source.json",
            lambda d: d[0].update(source_sha256="0" * 64),
        )
        reject("曲线交换文件替换", audit.check_extended, "Petrel工程/ocean_logs.tsv")
        reject(
            "测井工程归档替换", audit.check_extended, "Petrel工程/Native-AI-Logs.zip"
        )
        reject(
            "测井实测点误差异常",
            audit.check_extended,
            audit.NATIVE + "Native-Manual-Logs/import-logs.json",
            lambda d: d["objects"][0].update(max_md_error_m=10),
        )
        reject(
            "测井回读缺少零岩性代码",
            audit.check_extended,
            audit.NATIVE + "Native-AI-Logs/geometry-logs.json",
            lambda d: d["objects"][1].update(samples=10608),
        )
        reject(
            "三组完成前放行测井",
            audit.check_extended,
            audit.NATIVE + "Native-AI-Logs/stage-2-logs.json",
            lambda d: d.update(ready=True),
        )
        reject(
            "误把部分写入当作完整提交",
            audit.check_extended,
            "检查/Bridge-1.3.0/partial-write.json",
            lambda d: d.update(verified=True),
        )
        reject(
            "已保存工程允许写入",
            audit.check_extended,
            audit.BINARY_QA + "only/reopened-faults.json",
            lambda d: d.update(ready=True),
        )
        reject(
            "组序改变后仍使用旧清单",
            audit.check_extended,
            audit.BINARY_QA + "swap/stage-4-logs.json",
            lambda d: d["before"].update(FAULT=0),
        )
        reject(
            "原生解释通过了错位检查",
            audit.check_extended,
            audit.BINARY_QA + "mut/mutation.json",
            lambda d: d.update(code="OK"),
        )
        reject(
            "同名解释换来源仍可提交",
            audit.check_extended,
            audit.BINARY_QA + "mut/other-filename.json",
            lambda d: d.update(ready=True),
        )
        reject(
            "离线录制回放误称实机",
            audit.check_extended,
            audit.BINARY_QA + "manual/offline-replay.json",
            lambda d: d.update(live_petrel=True),
        )
        case = audit.NATIVE + "D34-UI-27/"
        reject(
            "断层棒坐标有偏移",
            audit.check_extended,
            case + "geometry-faults.json",
            lambda d: d["objects"][0].update(max_xyz_error_m=0.25),
        )
        reject(
            "断层写前未重新核对",
            audit.check_extended,
            case + "ready-1-faults.json",
            lambda d: d.update(ready=False),
        )
        reject(
            "曲线写后换井",
            audit.check_extended,
            case + "verify-logs.json",
            lambda d: d["objects"][0].update(wells=95),
        )
        reject(
            "测井前状态误计",
            audit.check_extended,
            case + "ready-0-logs.json",
            lambda d: d["before"].update(WELL_LOG=1),
        )
        reject(
            "重开后仍可写",
            audit.check_extended,
            case + "reopened.json",
            lambda d: d.update(writable=True),
        )
        reject(
            "管道少一次核对",
            audit.check_extended,
            case + "pipe-record.json",
            lambda d: d.update(checks=14),
        )
        reject(
            "重传一次写请求",
            audit.check_extended,
            case + "flow-evidence.json",
            lambda d: d["calls"].append(d["calls"][-3]),
        )
        reject(
            "节点错乱",
            audit.check_extended,
            case + "flow-evidence.json",
            lambda d: d["events"][25].update(kind="surfaces"),
        )
        reject(
            "模拟确认误称桌面",
            audit.check_extended,
            case + "ui-verified.json",
            lambda d: d.update(confirmation="desktop_dialog"),
        )
        reject(
            "页面运行跳过断点",
            audit.check_extended,
            case + "ui-verified.json",
            lambda d: d["stops"].pop(),
        )
        reject(
            "界面覆盖 AI 参数",
            audit.check_extended,
            case + "ui-approved.json",
            lambda d: d["steps"][3]["params"].update(nx=44),
        )
        reject(
            "替换已加载程序集",
            audit.check_extended,
            case + "flow-evidence.json",
            lambda d: d.update(binary_sha256="0" * 64),
        )
        reject(
            "手工参数被覆盖",
            audit.check_extended,
            audit.NATIVE + "D34-Manual-27/manual-tested-plan.json",
            lambda d: d["steps"][6]["params"].update(estimator="mean"),
        )
        reject("工作台安装包替换", audit.check_current, audit.CURRENT_ZIP)
        reject("最新桥接包替换", audit.check_current, audit.CURRENT_PIPE)
        reject(
            "错误放行旧桥接",
            audit.check_current,
            audit.CURRENT_UI + "断层解释版本保护/verified.json",
            lambda d: d.update(blocked_old_bridge=False),
        )
        reject(
            "兼容流程越过首个写入断点",
            audit.check_current,
            audit.CURRENT_UI + "AI建模与井分层交接/verified.json",
            lambda d: d.update(project_writes=1),
        )
        reject(
            "知识问答擅自执行",
            audit.check_current,
            audit.CURRENT_UI + "知识库与AI问答.json",
            lambda d: d["adviser"].update(executed=True),
        )
        reject(
            "AI 编排未通过",
            audit.check_current,
            audit.CURRENT_UI + "AI编排回归.json",
            lambda d: d["cases"][0].update(passed=False),
        )
        reject(
            "对话式修改漏断点",
            audit.check_current,
            audit.CURRENT_UI + "多轮编排.json",
            lambda d: d["rounds"][-1].update(breakpoints=[]),
        )
        desktop = audit.DESKTOP_LATEST
        saved = audit.NATIVE + "D34-Desktop-27/"
        fn = audit.check_desktop_latest
        reject("桌面工程包替换", fn, "Petrel工程/D34-UI-21.zip")
        reject("三维工程包替换", fn, "Petrel工程/D34-Desktop-27.zip")
        reject(
            "桌面实测与测试确认混淆",
            fn,
            desktop + "ui-verified.json",
            lambda d: d.update(confirmation="isolated_fixture"),
        )
        reject(
            "桌面确认遗漏网格",
            fn,
            desktop + "ui-verified.json",
            lambda d: d["web_confirmed_steps"].remove(17),
        )
        reject(
            "桌面草案未等确认",
            fn,
            desktop + "ui-draft.json",
            lambda d: d.update(executed=True),
        )
        reject(
            "桌面断点遗漏",
            fn,
            desktop + "ui-approved.json",
            lambda d: d["breakpoints"].pop(),
        )
        reject(
            "桌面复用其他批次",
            fn,
            desktop + "matched.json",
            lambda d: d.update(run_id=d["reference"]),
        )
        reject(
            "桌面质控出现倒置",
            fn,
            desktop + "first-9.json",
            lambda d: d[7].update(inverted_cells=1),
        )
        reject(
            "桌面写入前连接串线",
            fn,
            desktop + "paused-14.json",
            lambda d: d.update(pid=1),
        )
        reject(
            "桌面预检内容漂移",
            fn,
            desktop + "step-10.json",
            lambda d: d["result"].update(sha256="0" * 64),
        )
        reject(
            "桌面其他步骤回执",
            fn,
            desktop + "step-17.json",
            lambda d: d.update(index=11),
        )
        reject(
            "桌面分层复查未通过",
            fn,
            desktop + "step-21.json",
            lambda d: d["result"].update(verified=False),
        )
        reject(
            "三维重开未只读",
            fn,
            saved + "reopened.json",
            lambda d: d.update(writable=True),
        )
        reject(
            "三维重开指纹变化",
            fn,
            saved + "known-files.json",
            lambda d: d.update({"D34-Faults.pet": "1" * 64}),
        )
        reject(
            "三维工程断层几何不同",
            fn,
            saved + "geometry-faults.json",
            lambda d: d.update(exact=False),
        )
        reject(
            "三维工程来源替换",
            fn,
            audit.NATIVE + "D34-UI-27/import-logs.json",
            lambda d: d.update(verified=False),
        )
        manual_desk = audit.DESKTOP_MANUAL
        reject("手工桌面包替换", fn, "Petrel工程/D34-Manual-21.zip")
        reject(
            "手工桌面冒用 AI",
            fn,
            manual_desk + "ui-verified.json",
            lambda d: d.update(ai="live_5173"),
        )
        reject(
            "手工桌面遗漏九步校验",
            fn,
            manual_desk + "ui-verified.json",
            lambda d: d.update(validated=[9, 21]),
        )
        reject(
            "手工起始采样口径被改写",
            fn,
            manual_desk + "ui-draft.json",
            lambda d: d["steps"][8]["params"].update(well_tolerance_m=0.01),
        )
        reject(
            "手工节点确认来源串线",
            fn,
            manual_desk + "paused-20.json",
            lambda d: d.update(run="2541ea4c48d645c0"),
        )
        reject(
            "手工井轨迹复查异常",
            fn,
            manual_desk + "step-15.json",
            lambda d: d["result"]["objects"][0].update(samples=0),
        )
        reject(
            "手工桌面视图包标记错误",
            fn,
            audit.NATIVE + "manual-view-project.json",
            lambda d: d[0].update(mode="engine"),
        )
        reject(
            "手工测深标识变化",
            fn,
            audit.NATIVE + "D34-Manual-21/geometry-tops.json",
            lambda d: d["objects"][0]["horizons"][0].update(id="missing"),
        )
        mod = audit.MODULE_27
        fn = audit.check_interactive_module
        reject("六次确认工程包替换", fn, "Petrel工程/D34-Bridge-27.zip")
        reject(
            "模块入口点不符",
            fn,
            mod + "test-ready.json",
            lambda d: d.update(module="Unknown"),
        )
        reject(
            "误记为测试确认",
            fn,
            mod + "ui-verified.json",
            lambda d: d.update(confirmation="isolated_fixture"),
        )
        reject(
            "未核对六组写入",
            fn,
            mod + "pipe-record.json",
            lambda d: d.update(checks=14),
        )
        reject("原生确认截图错配", fn, mod + "approve-23.jpg")
        reject(
            "断层确认窗口串批次",
            fn,
            mod + "paused-26.json",
            lambda d: d.update(batch="CL_Map_6d38616a"),
        )
        reject(
            "测井复查原始记录不同",
            fn,
            mod + "recheck-logs.json",
            lambda d: d.update(raw_equal=False),
        )
        reject(
            "分层复查误改原始测深",
            fn,
            mod + "recheck-tops.json",
            lambda d: d.update(changed=["md"]),
        )
        reject(
            "掩盖只读工程内存修改标志",
            fn,
            mod + "geometry-faults.json",
            lambda d: d.update(dirty=False),
        )
        reject(
            "误将引擎退出记录成正常",
            fn,
            mod + "engine-exit.json",
            lambda d: d.update(clean_shutdown=True),
        )
        reject(
            "跨域事件缺失",
            fn,
            mod + "engine-exit.json",
            lambda d: d["domain_exit_events"].pop(),
        )
        reject(
            "模块验收批次与基准混用",
            fn,
            mod + "matched.json",
            lambda d: d.update(run_id=d["reference"]),
        )
        fn = audit.check_flow_reuse
        reused = audit.REUSE_UI + "verified.json"
        catalog = audit.REUSE_UI + "library-check.json"
        reject("丢失浏览器隔离", fn, reused, lambda d: d.update(contexts=1))
        reject(
            "复用测试变成实际执行",
            fn,
            reused,
            lambda d: d["requests"].update(execute=1),
        )
        reject(
            "重开最后一个断点被改",
            fn,
            reused,
            lambda d: d["inputs"][-1]["breakpoints"].pop(),
        )
        reject(
            "刷新后内容被替换",
            fn,
            reused,
            lambda d: d["inputs"][0].update(reloaded="0" * 64),
        )
        reject(
            "已有库载入与本地导入不一致",
            fn,
            reused,
            lambda d: d["inputs"][0].update(library="1" * 64),
        )
        reject(
            "错误声明区间示例已入库",
            fn,
            reused,
            lambda d: d["inputs"][-1].update(library="1" * 64),
        )
        reject(
            "线上库定义摘要替换",
            fn,
            catalog,
            lambda d: d["definitions"][0].update(definition_sha256="0" * 64),
        )
        reject(
            "手工流程丢失井轨迹容差",
            fn,
            audit.NATIVE_FLOW + "full-manual.json",
            lambda d: d["steps"][8]["params"].pop("well_tolerance_m"),
        )
        reject("流程校验屏幕记录错配", fn, audit.REUSE_UI + "ai-27.png")
        fn = audit.check_command_catalog
        viewed = audit.COMMAND_OUT + "commands-verified.json"
        live = audit.CATALOG + "Petrel-live-catalog.json"
        cmds = audit.CATALOG + "command-checks.json"
        reject(
            "命令样例导入发出了执行请求",
            fn,
            viewed,
            lambda d: d["workbench"]["calls"].update(execute=1),
        )
        reject(
            "下载新增了执行步骤",
            fn,
            viewed,
            lambda d: d["downloads"].update(ViewWorkflow="a" * 64),
        )
        reject(
            "丢失字面空格",
            fn,
            live,
            lambda d: d.update(commands=[name.strip() for name in d["commands"]]),
        )
        reject(
            "上下文检查变成调用",
            fn,
            cmds,
            lambda d: d["checks"][0].update(invoked=True),
        )
        reject("重写了核对时的进程号", fn, cmds, lambda d: d["bridge"].update(pid=1))
        reject("命令样例缺失", fn, viewed, lambda d: d["templates"].pop("ViewWorkflow"))
        reject("省略未通过参数校验的命令", fn, viewed, lambda d: d.update(blocked=[]))
        reject(
            "命令样例改名",
            fn,
            viewed,
            lambda d: d["templates"].update(ViewWorkflow="other.json"),
        )
        reject("命令页错误声称已调用", fn, viewed, lambda d: d.update(invoked=True))
        reject(
            "新索引中未经过工作台导入",
            audit.check_catalog,
            audit.CATALOG_CURRENT_LOG,
            lambda d: d.update(workbench=False),
        )
        fn = audit.check_workbench
        reject("1.12 工作台安装包替换", fn, audit.BENCH_ZIP)
        for label, where, tamper in (
            (
                "手工试算错用投影面积",
                "手工搭建",
                lambda d: d["checks"].update(chained_areas=[4000, 4000]),
            ),
            (
                "手工断层组丢失",
                "手工搭建",
                lambda d: d["checks"]["base_faults"]["groups"].pop(),
            ),
            (
                "关闭经验仍记录",
                "手工搭建",
                lambda d: d["checks"]["journal"].update(paused_muted=False),
            ),
            (
                "AI 跳过第七步",
                "AI分段",
                lambda d: d["checks"]["batch"]["executed"].remove(7),
            ),
            (
                "AI 拼装漏掉断点",
                "AI分段",
                lambda d: d["checks"]["combined"]["breakpoints"].pop(),
            ),
            (
                "AI 草稿越权执行",
                "AI分段",
                lambda d: d["checks"]["draft"].update(executed=True),
            ),
            (
                "AI 文件摘要替换",
                "AI分段",
                lambda d: d["checks"]["batch"]["hashes"].update({"grid.npz": "f" * 64}),
            ),
            ("跨页草稿未用当前工作台", "草稿保护", lambda d: d.update(asset="wrong")),
            (
                "越过预检提交",
                "实机调试",
                lambda d: d["events"][2].update(executed=True),
            ),
            ("续跑漏掉原暂停节点", "实机调试", lambda d: d["events"].pop(3)),
            (
                "运行区间多跑上游",
                "实机调试",
                lambda d: d["actions"][5]["receipts"].insert(0, 1),
            ),
            (
                "实机读取跨工程",
                "实机调试",
                lambda d: d.update(unnamed_clean_same_session=False),
            ),
            ("实机请求未限定", "实机调试", lambda d: d["requests"].update(execute=1)),
            (
                "浏览器重载后流程变化",
                "复用",
                lambda d: d["inputs"][0].update(reloaded="x"),
            ),
            (
                "问答缺工作台故障经验",
                "知识库",
                lambda d: d["queries"].pop("全部 / 写入结果未知"),
            ),
            (
                "资料问答触发执行",
                "知识库",
                lambda d: d["adviser"].update(executed=True),
            ),
        ):
            reject(label, fn, audit.BENCH + where + "/verified.json", tamper)
        reject(
            "四批缺手工复查",
            fn,
            audit.BENCH + "四批结果核对.json",
            lambda d: d["by_batch"].pop(audit.DESKTOP_PROJECTS[0][-1]),
        )
    if any(audit.sha(p) != digests[k] for k, p in items.items()):
        raise RuntimeError("Study changed during verification")
    return blocked


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("folder", "scratch", "output"):
        parser.add_argument("--" + key, required=True, type=Path)
    args = parser.parse_args()
    if any(
        p.resolve().is_relative_to(args.folder.resolve())
        for p in (args.scratch, args.output)
    ):
        raise ValueError("Use a separate scratch and output directory")
    tests = exercises(
        args.folder.resolve(strict=True), args.scratch.resolve(strict=True)
    )
    with args.output.open("x", encoding="utf-8") as f:
        json.dump(tests, f, ensure_ascii=False, indent=2)
    print("PASS", len(tests), "substitutions rejected, study files unchanged")
