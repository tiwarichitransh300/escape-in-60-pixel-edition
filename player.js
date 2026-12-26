export class Player{
 constructor(start){this.x=start.x;this.y=start.y;this.moves=0;this.collectedKeys=new Set();this.busy=false}
 move(dx,dy,maze){if(this.busy)return false;const dir=dx===1?1:dx===-1?3:dy===1?2:0,cell=maze.cells[this.y][this.x];if(cell.t[dir])return 'wall';const nx=this.x+dx,ny=this.y+dy;if(nx<0||ny<0||nx>=maze.cols||ny>=maze.rows)return 'wall';this.x=nx;this.y=ny;this.moves++;return true}
}
