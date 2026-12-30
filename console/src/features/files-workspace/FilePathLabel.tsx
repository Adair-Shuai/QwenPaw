import styles from "./FilePathLabel.module.less";

export default function FilePathLabel({
  name,
  prefix,
}: {
  name: string;
  prefix?: string;
}) {
  return (
    <span className={styles.path}>
      <bdi>
        {prefix && <span className={styles.prefix}>{prefix}</span>}
        {name}
      </bdi>
    </span>
  );
}
