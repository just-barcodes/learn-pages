import { Code, Ext, Simplified } from "../components/bits";

export function Process() {
  return (
    <>
      <p>
        The page follows one container from start to finish. Start it on a Linux host with Docker:
      </p>
      <Code>{`$ docker run -d --name web --memory 256m -p 8080:80 nginx:1.27`}</Code>
      <p>Now look for it from the host, with the host's own ps:</p>
      <Code>{`$ ps -eo pid,ppid,user,args | grep '[n]ginx'
   4233    4211 root     nginx: master process nginx -g daemon off;
   4290    4233 101      nginx: worker process
   4291    4233 101      nginx: worker process

$ ps -o pid,ppid,args -p 4211
   4211       1 /usr/bin/containerd-shim-runc-v2 -namespace moby -id 3f9c… -address /run/containerd/containerd.sock`}</Code>
      <p>
        nginx is an ordinary process in the host's process table, with a host PID. Its parent is a
        small program called containerd-shim-runc-v2, whose parent is PID 1. The master runs as
        root, which is uid 0 on the host too. The workers run as uid 101, the user{" "}
        <code>nginx</code> in the image. ps looks the uid up in the host's <code>/etc/passwd</code>,
        which here has no user 101, so it prints the number. On a host where 101 belongs to another
        user, ps prints that user's name.
      </p>
      <p>There is no second kernel. Both sides report the same one:</p>
      <Code>{`$ uname -r
6.8.0-55-generic
$ docker exec web uname -r
6.8.0-55-generic`}</Code>
      <p>
        What makes the process a container is stored with it in the kernel. Compare its namespaces
        and its cgroup with those of a shell on the host:
      </p>
      <Code>{`$ sudo readlink /proc/4233/ns/{pid,net,mnt,uts,ipc,cgroup,user}
pid:[4026532703]
net:[4026532705]
mnt:[4026532700]
uts:[4026532701]
ipc:[4026532702]
cgroup:[4026532764]
user:[4026531837]

$ readlink /proc/$$/ns/{pid,net,user}
pid:[4026531836]
net:[4026531840]
user:[4026531837]

$ cat /proc/4233/cgroup
0::/system.slice/docker-3f9c….scope`}</Code>
      <p>
        Six of its namespaces differ from the host's. The user namespace is the host's own, which is
        why root inside is root outside. Four kernel features set this process apart:
      </p>
      <ul>
        <li>
          <strong>Its view.</strong> Namespaces give it its own PID numbers (nginx is PID 1 inside),
          hostname, mount table and network stack.
        </li>
        <li>
          <strong>Its budget.</strong> The cgroup <code>docker-3f9c….scope</code> holds{" "}
          <code>memory.max = 268435456</code>, the 256 MiB from <code>--memory</code>.
        </li>
        <li>
          <strong>Its root file system.</strong> An overlay mount of the image layers, made its{" "}
          <code>/</code> with pivot_root.
        </li>
        <li>
          <strong>Its powers.</strong> 14 capabilities instead of all of them, a seccomp filter on
          system calls, and an AppArmor or SELinux profile.
        </li>
      </ul>
      <p>
        Each is a separate kernel feature, documented in{" "}
        <Ext href="https://man7.org/linux/man-pages/man7/namespaces.7.html">namespaces(7)</Ext>,{" "}
        <Ext href="https://docs.kernel.org/admin-guide/cgroup-v2.html">cgroup v2</Ext>,{" "}
        <Ext href="https://docs.kernel.org/filesystems/overlayfs.html">overlayfs</Ext> and{" "}
        <Ext href="https://man7.org/linux/man-pages/man7/capabilities.7.html">capabilities(7)</Ext>.
        The kernel has no object called a container. The next section shows which program sets up
        these features, and the one after that what each one does.
      </p>
      <p>
        On macOS and Windows, Docker Desktop runs the same Docker Engine inside a Linux VM (
        <Ext href="https://docs.docker.com/desktop/features/vmm/">Docker Desktop VMM</Ext>). The
        container is still a process, on the VM's Linux kernel. Docker Desktop on Linux uses a VM
        too.
      </p>
      <Simplified>
        the PIDs, the container ID 3f9c… and the namespace numbers are from one example host and are
        reused across the page. The cgroup path assumes the systemd cgroup driver, the default on
        systemd hosts with cgroup v2.
      </Simplified>
    </>
  );
}
