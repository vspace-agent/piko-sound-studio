/* Browser AudioWorklet: batch stereo PCM from the live instrument master. */
class MushroomCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.left = new Float32Array(4096);
    this.right = new Float32Array(4096);
    this.position = 0;
    this.active = true;
    this.port.onmessage = event => {
      if (event.data === "stop") {
        this.flush();
        this.active = false;
        this.port.postMessage({type:"stopped"});
      }
    };
  }
  flush() {
    if (!this.position) return;
    const left = this.left.slice(0, this.position);
    const right = this.right.slice(0, this.position);
    this.port.postMessage({type:"samples",left,right},
      [left.buffer,right.buffer]);
    this.position = 0;
  }
  process(inputs, outputs) {
    // The processor's output remains silent; live monitoring uses the
    // existing direct master-to-speakers connection, so no doubled audio.
    const input=inputs[0];
    const output=outputs[0];
    if(output) for(const channel of output) channel.fill(0);
    if (!this.active || !input || !input.length) return true;
    const left=input[0],right=input[1]||left;
    if(!left) return true;
    for(let i=0;i<left.length;i++){
      this.left[this.position]=left[i];
      this.right[this.position]=right[i];
      this.position++;
      if(this.position===4096) this.flush();
    }
    return true;
  }
}
registerProcessor("mushroom-capture-processor",MushroomCaptureProcessor);
