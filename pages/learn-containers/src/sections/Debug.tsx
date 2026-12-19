import { Code, Ext } from "../components/bits";

export function Debug() {
  return (
    <>
      <p>
        Since a container is a process with kernel settings, the host can read all of them directly.
        This works when <code>docker exec</code> does not: the image has no shell, the tools you
        need are missing, or the container keeps crashing. All commands run on the host. Lines that
        need root show sudo; run the podman lines as the user who started the rootless container.
      </p>

      <h3>Find the process</h3>
      <Code>{`$ docker inspect -f '{{.State.Pid}}' web
4233
$ podman inspect -f '{{.State.Pid}}' web
5160
$ sudo crictl inspect -o go-template --template '{{.info.pid}}' <container-id>
7311
$ sudo ctr -n moby task ls
TASK       PID     STATUS
3f9c…      4233    RUNNING`}</Code>
      <p>
        The PID is the host PID of the container's PID 1. <code>ctr</code> is containerd's own
        debugging client; Docker's containers are in containerd's namespace <code>moby</code>,
        Kubernetes' in <code>k8s.io</code>. These are groupings inside containerd, not Linux
        namespaces.
      </p>

      <h3>Enter its namespaces</h3>
      <Code>{`$ sudo nsenter -t 4233 -n ss -ltnp
State   Recv-Q  Send-Q  Local Address:Port  Peer Address:Port  Process
LISTEN  0       511     0.0.0.0:80          0.0.0.0:*          users:(("nginx",pid=4233,fd=6))

$ sudo nsenter -t 4233 -a sh`}</Code>
      <p>
        <Ext href="https://man7.org/linux/man-pages/man1/nsenter.1.html">nsenter</Ext> calls
        setns(2) for the namespaces you name, then runs a program. With only <code>-n</code>, you
        get the container's network but keep the host's file system, so the host's <code>ss</code>,{" "}
        <code>tcpdump</code> or <code>curl</code> work inside an image that has none of them. With{" "}
        <code>-a</code> you enter all of them, including the mount namespace, and only the image's
        programs exist. nsenter keeps your capabilities, seccomp and AppArmor state, so you are less
        restricted than the container.
      </p>

      <h3>Read its limits and OOM kills</h3>
      <Code>{`$ cat /proc/4233/cgroup
0::/system.slice/docker-3f9c….scope
$ cd /sys/fs/cgroup/system.slice/docker-3f9c….scope
$ cat memory.max memory.current
268435456
201383936
$ cat memory.events
low 0
high 0
max 1825
oom 3
oom_kill 3
oom_group_kill 0`}</Code>
      <p>
        <code>max</code> counts how often the group hit its limit and the kernel had to reclaim;{" "}
        <code>oom_kill</code> counts processes the OOM killer killed (
        <Ext href="https://docs.kernel.org/admin-guide/cgroup-v2.html#memory-interface-files">
          memory interface files
        </Ext>
        ). Here three were killed and the container still runs, so the victims were nginx workers,
        which the master restarted.
      </p>
      <p>
        If the container exited with 137, its cgroup is gone. 137 only means SIGKILL, which{" "}
        <code>docker kill</code> or a stop timeout also sends. Docker or the CRI runtime keeps the
        limit and the reason, and the kernel log has the kill:
      </p>
      <Code>{`$ docker inspect -f '{{.HostConfig.Memory}} {{.State.OOMKilled}} {{.State.ExitCode}}' web
268435456 true 137
$ sudo crictl inspect -o go-template --template '{{.status.reason}} {{.status.exitCode}}' <container-id>
OOMKilled 137
$ journalctl -k | grep -i 'out of memory'
… Memory cgroup out of memory: Killed process 4233 (nginx) total-vm:301940kB, anon-rss:262012kB, file-rss:1536kB, shmem-rss:0kB, UID:0 pgtables:612kB oom_score_adj:0`}</Code>

      <h3>Check its privileges</h3>
      <Code>{`$ grep -E '^(CapEff|NoNewPrivs|Seccomp):' /proc/4233/status
CapEff:   00000000a80425fb
NoNewPrivs:   0
Seccomp:  2
$ capsh --decode=00000000a80425fb
0x00000000a80425fb=cap_chown,cap_dac_override,cap_fowner,cap_fsetid,cap_kill,cap_setgid,cap_setuid,cap_setpcap,cap_net_bind_service,cap_net_raw,cap_sys_chroot,cap_mknod,cap_audit_write,cap_setfcap
$ cat /proc/4233/attr/current
docker-default (enforce)`}</Code>
      <p>
        Seccomp mode 2 means a filter is installed; 0 means none. A privileged container shows{" "}
        <code>000001ffffffffff</code>, <code>Seccomp: 0</code> and <code>unconfined</code>.
      </p>

      <h3>Look at its file system</h3>
      <Code>{`$ sudo grep ' / ' /proc/4233/mountinfo
… / / rw,relatime - overlay overlay rw,lowerdir=…/snapshots/7/fs:…,upperdir=…/snapshots/8/fs,workdir=…/snapshots/8/work
$ sudo ls /proc/4233/root/etc/nginx/conf.d
default.conf
$ sudo ls /var/lib/containerd/io.containerd.snapshotter.v1.overlayfs/snapshots/8/fs
etc  run  var`}</Code>
      <p>
        <code>/proc/&lt;pid&gt;/root</code> is the container's root as the process sees it, so you
        can read its files from the host without entering it. The <code>upperdir</code> holds only
        what the container changed since it started: here nginx's PID file, its cache directories
        and the files the entrypoint rewrote in <code>/etc</code>.
      </p>

      <h3>Read the spec it was started with</h3>
      <Code>{`$ sudo jq -c '.linux.resources.memory.limit, .process.args' \\
    /run/containerd/io.containerd.runtime.v2.task/moby/3f9c…/config.json
268435456
["/docker-entrypoint.sh","nginx","-g","daemon off;"]
$ podman inspect web | jq '.[0].OCIConfigPath'
"/home/alice/.local/share/containers/storage/overlay-containers/…/userdata/config.json"`}</Code>
      <p>
        The bundle's config.json is what runc actually got, after every default and flag was
        applied. When a container behaves differently from what <code>docker run</code> suggests,
        this file settles it.
      </p>
    </>
  );
}
