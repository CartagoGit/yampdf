//go:build !linux && !darwin && !freebsd

package yampdf

import "os/exec"

func configureCancellation(_ *exec.Cmd) {}
