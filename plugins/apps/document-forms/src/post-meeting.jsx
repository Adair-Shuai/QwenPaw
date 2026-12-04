const React = window.QwenPaw.host.React;

export default function PostMeetingForm({
  draft,
  recipients,
  onGenerate,
  pending,
  onChange,
  onOpenSelection,
}) {
  const saved = draft.post_meeting;
  const meeting = pending ?? draft.post_meeting_draft ?? {
    date: draft.timeline_times?.negotiation?.start?.slice(0, 10) || "",
    location:
      draft.fields.find((field) => field.key === "place.negotiation")?.value ||
      "",
    members: "",
    selected: "",
    process: "",
    decision: "",
    offers: [],
    ...saved,
  };
  const names = [
    ...new Set(recipients.map((recipient) => recipient.name).filter(Boolean)),
  ];
  const offers = names.map((name) => {
    const prior = meeting.offers.find((offer) => offer.name === name);
    return {
      name,
      included: !saved || !!prior,
      first_quote: "",
      final_quote: "",
      score: "",
      ...prior,
    };
  });
  const included = offers.filter((offer) => offer.included);
  function change(update) {
    onChange({ ...meeting, offers, ...update });
  }
  function changeOffer(name, update) {
    const next = offers.map((offer) =>
      offer.name === name ? { ...offer, ...update } : offer,
    );
    change({
      offers: next,
      ...(update.included === false && name === meeting.selected
        ? { selected: "" }
        : {}),
    });
  }
  return (
    <section className="df-paper df-post-meeting" aria-label="会后材料填报">
      <h2>会后材料</h2>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onGenerate({
            ...meeting,
            offers: included.map(
              ({ name, first_quote, final_quote, score }) => ({
                name,
                first_quote,
                final_quote: final_quote === "" ? null : final_quote,
                score: score === "" ? null : score,
              }),
            ),
          });
        }}
      >
        <div className="df-fields">
          <label className="df-field">
            实际谈判日期
            <input
              type="date"
              value={meeting.date}
              required
              onChange={(event) => change({ date: event.target.value })}
            />
          </label>
          <label className="df-field">
            实际谈判地点
            <input
              value={meeting.location}
              required
              maxLength={300}
              onChange={(event) => change({ location: event.target.value })}
            />
          </label>
          <label className="df-field df-span">
            谈判组成员
            <input
              value={meeting.members}
              required
              maxLength={1200}
              onChange={(event) => change({ members: event.target.value })}
            />
          </label>
        </div>
        {!offers.length && <p className="df-muted">请先补齐受邀单位。</p>}
        {offers.length > 0 && (
          <div className="df-meeting-offers">
            <table>
              <thead>
                <tr>
                  <th>受邀单位</th>
                  <th>参会</th>
                  <th>一次报价（万元）</th>
                  <th>二次报价（万元）</th>
                  <th>综合评分</th>
                </tr>
              </thead>
              <tbody>
                {offers.map((offer) => (
                  <tr key={offer.name}>
                    <th scope="row">
                      {draft.recipient_source === "selection" &&
                      onOpenSelection ? (
                        <a
                          href="#df-node-form"
                          className="df-reference-token"
                          onClick={(event) => {
                            event.preventDefault();
                            onOpenSelection(offer.name);
                          }}
                        >
                          【{offer.name}】
                        </a>
                      ) : (
                        offer.name
                      )}
                    </th>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={offer.name + "参会"}
                        checked={included.includes(offer)}
                        onChange={(event) =>
                          changeOffer(offer.name, {
                            included: event.target.checked,
                          })
                        }
                      />
                    </td>
                    {[
                      ["first_quote", "一次报价"],
                      ["final_quote", "二次报价"],
                      ["score", "综合评分"],
                    ].map(([key, label]) => (
                      <td key={key} className="df-field">
                        <input
                          type="number"
                          min="0"
                          step="0.0001"
                          max={key === "score" ? 100 : undefined}
                          aria-label={offer.name + label}
                          required={
                            included.includes(offer) && key === "first_quote"
                          }
                          disabled={!included.includes(offer)}
                          value={offer[key] ?? ""}
                          onChange={(event) =>
                            changeOffer(offer.name, {
                              [key]: event.target.value,
                            })
                          }
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="df-fields">
          <label className="df-field df-span">
            拟签约单位
            <select
              value={
                included.some((offer) => offer.name === meeting.selected)
                  ? meeting.selected
                  : ""
              }
              required
              onChange={(event) => change({ selected: event.target.value })}
            >
              <option value="">请选择</option>
              {included.map((offer) => (
                <option key={offer.name}>{offer.name}</option>
              ))}
            </select>
          </label>
          <label className="df-field df-span">
            谈判过程（选填）
            <textarea
              rows={3}
              maxLength={10000}
              value={meeting.process}
              onChange={(event) => change({ process: event.target.value })}
            />
          </label>
          <label className="df-field df-span">
            其他决议（选填）
            <textarea
              rows={3}
              maxLength={10000}
              value={meeting.decision}
              onChange={(event) => change({ decision: event.target.value })}
            />
          </label>
        </div>
        <div className="df-actions">
          <button
            className="df-primary"
            type="submit"
            disabled={!included.length}
          >
            生成谈判纪要和非招标方案报表
          </button>
        </div>
      </form>
    </section>
  );
}
